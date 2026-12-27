package main

import (
	"bufio"
	"bytes"
	"context"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync/atomic"
	"syscall"
	"testing"
	"time"
)

const (
	indexPage = "<!doctype html><title>the page</title>"
	secret    = "outside-the-folder"
)

type logs struct{ bytes.Buffer }

// folder makes built files and mails, with things that must never be served beside and inside them.
func folder(t *testing.T) (files, mail string) {
	t.Helper()
	top := t.TempDir()
	files, mail = filepath.Join(top, "files"), filepath.Join(top, "mail")
	for name, body := range map[string]string{
		"secret.txt":                       secret,
		"files/index.html":                 indexPage,
		"files/assets/app-1a2b.js":         "console.log(1)",
		"files/assets/app-1a2b.js.map":     secret,
		"files/assets/font-1.woff2":        "font",
		"files/favicon.svg":                "<svg/>",
		"files/odin.webmanifest":           "{}",
		"files/.env":                       secret,
		"files/.well-known/x":              secret,
		"files/assets/.hidden":             secret,
		"mail/index.json":                  `{"default":"en","etags":{"signin_code":{"en":"\"aaa\"","de":"\"bbb\""}}}`,
		"mail/signin_code/en.json":         `{"subject":"en"}`,
		"mail/signin_code/de.json":         `{"subject":"de"}`,
		"mail/signin_code/not-listed.json": secret,
	} {
		at := filepath.Join(top, name)
		if err := os.MkdirAll(filepath.Dir(at), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(at, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	// A relative and an absolute link that leave the folder, and one to a folder outside.
	for link, to := range map[string]string{
		"leak.txt": "../secret.txt", "assets/leak.js": filepath.Join(top, "secret.txt"), "up": "..",
	} {
		if err := os.Symlink(to, filepath.Join(files, link)); err != nil {
			t.Fatal(err)
		}
	}
	return files, mail
}

func newTestSite(t *testing.T, base, preview string) (*site, *logs) {
	t.Helper()
	files, mail := folder(t)
	out := &logs{}
	s, err := newSite(options{files: files, mail: mail, base: base, preview: preview, every: time.Minute},
		slog.New(slog.NewJSONHandler(out, nil)))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(s.close)
	return s, out
}

func ask(h http.Handler, method, target string, header ...string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, "http://front"+target, nil)
	for i := 0; i+1 < len(header); i += 2 {
		r.Header.Add(header[i], header[i+1])
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func headers(t *testing.T, what string, w *httptest.ResponseRecorder, ancestors string) {
	t.Helper()
	h := w.Header()
	want := "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; " +
		"connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors " + ancestors
	if got := h.Get("Content-Security-Policy"); got != want {
		t.Errorf("%s: policy %q", what, got)
	}
	if h.Get("X-Content-Type-Options") != "nosniff" || h.Get("Referrer-Policy") != "same-origin" {
		t.Errorf("%s: headers %v", what, h)
	}
}

func TestPublic_Files(t *testing.T) {
	s, _ := newTestSite(t, "/console/", "")
	h := s.public()
	for _, c := range []struct {
		path, body, kind, cache string
		status                  int
	}{
		{"/console/", indexPage, "text/html", "no-store", 200},
		{"/console/index.html", indexPage, "text/html", "no-store", 200},
		{"/console/traces/tr_1?q=x", indexPage, "text/html", "no-store", 200},
		{"/console/assets/app-1a2b.js", "console.log(1)", "text/javascript", "public, max-age=31536000, immutable", 200},
		{"/console/assets/font-1.woff2", "font", "font/woff2", "public, max-age=31536000, immutable", 200},
		{"/console/favicon.svg", "<svg/>", "image/svg+xml", "no-cache", 200},
		{"/console/odin.webmanifest", "{}", "application/manifest+json", "no-cache", 200},
		// A directory is not listed.
		{"/console/up", indexPage, "text/html", "no-store", 200},
		{"/console/assets/", "not found\n", "text/plain", "no-store", 404},
		{"/console/assets", indexPage, "text/html", "no-store", 200},
		{"/console/assets/gone-9.js", "not found\n", "text/plain", "no-store", 404},
		{"/other", "not found\n", "text/plain", "no-store", 404},
		{"/", "not found\n", "text/plain", "no-store", 404},
	} {
		w := ask(h, "GET", c.path)
		if w.Code != c.status || w.Body.String() != c.body || !strings.HasPrefix(w.Header().Get("Content-Type"), c.kind) ||
			w.Header().Get("Cache-Control") != c.cache {
			t.Errorf("%s: %d %q %v", c.path, w.Code, w.Body.String(), w.Header())
		}
		headers(t, c.path, w, "'none'")
	}
	if w := ask(h, "GET", "/console"); w.Code != 301 || w.Header().Get("Location") != "/console/" {
		t.Errorf("/console: %d %v", w.Code, w.Header())
	}
}

func TestPublic_PathsThatAreRefused(t *testing.T) {
	for _, base := range []string{"/console/", "/"} {
		s, _ := newTestSite(t, base, "")
		h := s.public()
		for _, p := range []string{
			"../secret.txt", "assets/../../secret.txt", "%2e%2e/secret.txt", "%2E%2E%2Fsecret.txt", "..%2fsecret.txt",
			"a%00b", "assets%5capp-1a2b.js", "assets%2fapp-1a2b.js", "assets\\app-1a2b.js", "..%5csecret.txt", "assets//app-1a2b.js", "/favicon.svg",
			".env", "%2eenv", ".well-known/x", "assets/.hidden", "assets/./app-1a2b.js", "assets/app-1a2b.js.map",
			"assets/app-1a2b.js.MAP",
		} {
			w := ask(h, "GET", base+p)
			if w.Code != 404 || strings.Contains(w.Body.String(), secret) || w.Body.String() == indexPage {
				t.Errorf("%s%s: %d %q", base, p, w.Code, w.Body.String())
			}
			headers(t, p, w, "'none'")
		}
		// A link that leaves the folder gives nothing of what it points at.
		for _, p := range []string{"leak.txt", "assets/leak.js", "up/secret.txt"} {
			if w := ask(h, "GET", base+p); strings.Contains(w.Body.String(), secret) {
				t.Errorf("%s: the folder was left", p)
			}
		}
	}
}

func TestPublic_NothingOfTheInternalListener(t *testing.T) {
	s, _ := newTestSite(t, "/", "")
	for _, p := range []string{"/healthz", "/readyz", "/_mail", "/_mail/signin_code", "/_mail/signin_code?lang=de", "/%5fmail/signin_code", "/index.json"} {
		w := ask(s.public(), "GET", p)
		if strings.Contains(w.Body.String(), "subject") || strings.Contains(w.Body.String(), "etags") || w.Body.String() == "ok\n" {
			t.Errorf("%s: %q", p, w.Body.String())
		}
		if p != "/index.json" && w.Code != 404 {
			t.Errorf("%s: %d", p, w.Code)
		}
	}
}

func TestInternal_NothingOfThePages(t *testing.T) {
	s, _ := newTestSite(t, "/", "")
	h := s.internal()
	for _, p := range []string{"/", "/index.html", "/assets/app-1a2b.js", "/favicon.svg", "/_mail/", "/_mail/index",
		"/_mail/index.json", "/_mail/signin_code/en", "/_mail/signin_code/not-listed", "/_mail/../secret.txt",
		"/_mail/%2e%2e%2fsecret", "/_mail/verify_email"} {
		w := ask(h, "GET", p)
		if w.Code != 404 {
			t.Errorf("%s: %d %q", p, w.Code, w.Body.String())
		}
		headers(t, p, w, "'none'")
	}
	for _, p := range []string{"/healthz", "/readyz"} {
		w := ask(h, "GET", p)
		if w.Code != 200 || w.Body.String() != "ok\n" {
			t.Errorf("%s: %d", p, w.Code)
		}
		headers(t, p, w, "'none'")
	}
}

func TestMethods(t *testing.T) {
	s, _ := newTestSite(t, "/", "")
	for _, h := range []http.Handler{s.public(), s.internal()} {
		for _, m := range []string{"POST", "PUT", "DELETE", "PATCH", "OPTIONS", "TRACE"} {
			w := ask(h, m, "/healthz")
			if w.Code != 405 || w.Header().Get("Allow") != "GET, HEAD" {
				t.Errorf("%s: %d %v", m, w.Code, w.Header())
			}
			headers(t, m, w, "'none'")
		}
	}
	server := httptest.NewServer(s.public())
	defer server.Close()
	res, err := http.Head(server.URL + "/assets/app-1a2b.js")
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = res.Body.Close() }()
	body, _ := io.ReadAll(res.Body)
	if res.StatusCode != 200 || len(body) != 0 || res.ContentLength != int64(len("console.log(1)")) {
		t.Errorf("HEAD: %d %d %q", res.StatusCode, res.ContentLength, body)
	}
}

func TestFraming(t *testing.T) {
	portal, _ := newTestSite(t, "/", "/_preview/")
	console, _ := newTestSite(t, "/console/", "")
	headers(t, "preview", ask(portal.public(), "GET", "/_preview/section"), "'self'")
	for _, p := range []string{"/", "/account", "/_preview", "/_previews/x", "/a/_preview/x", "/_preview/../account",
		"/_preview/%2e%2e/account", "/_preview/.x"} {
		headers(t, p, ask(portal.public(), "GET", p), "'none'")
	}
	headers(t, "console", ask(console.public(), "GET", "/console/_preview/x"), "'none'")
	headers(t, "internal", ask(portal.internal(), "GET", "/_preview/section"), "'none'")
}

func TestFaultKeepsTheHeaders(t *testing.T) {
	s, _ := newTestSite(t, "/", "")
	w := ask(s.wrap("public", func(*recorder, *http.Request) { panic("boom") }), "GET", "/")
	if w.Code != 500 {
		t.Fatalf("%d", w.Code)
	}
	headers(t, "fault", w, "'none'")
}

func TestMail_LanguageAndETag(t *testing.T) {
	s, _ := newTestSite(t, "/", "")
	h := s.internal()
	for query, want := range map[string]string{
		"?lang=de": "de", "?lang=de-CH": "de", "?lang=DE": "de", "?lang=en": "en", "?lang=fr": "en", "": "en", "?lang=": "en",
		"?lang=../de": "en", "?lang=de%2F..%2F..%2Fsecret": "en", "?lang=%00": "en", "?lang=" + strings.Repeat("d", 4000): "en",
		"?lang=de&lang=en": "de",
	} {
		w := ask(h, "GET", "/_mail/signin_code"+query)
		if w.Code != 200 || w.Body.String() != `{"subject":"`+want+`"}` || !strings.HasPrefix(w.Header().Get("Content-Type"), "application/json") {
			t.Errorf("%.40s: %d %q", query, w.Code, w.Body.String())
		}
	}
	for value, status := range map[string]int{
		`"bbb"`: 304, `W/"bbb"`: 304, `"x", "bbb"`: 304, `"x",W/"bbb" , "y"`: 304, "*": 304,
		`"aaa"`: 200, `bbb`: 200, `"x", "y"`: 200, "": 200,
	} {
		w := ask(h, "GET", "/_mail/signin_code?lang=de", "If-None-Match", value)
		if w.Code != status || w.Header().Get("ETag") != `"bbb"` || (status == 304) != (w.Body.Len() == 0) {
			t.Errorf("If-None-Match %q: %d %v", value, w.Code, w.Header())
		}
	}
	if w := ask(h, "HEAD", "/_mail/signin_code"); w.Code != 200 || w.Body.Len() != 0 {
		t.Errorf("HEAD: %d %q", w.Code, w.Body.String())
	}
}

func TestLogo_OnlyACheckedOrigin(t *testing.T) {
	for value, want := range map[string]string{
		"": "", "/brand/logo.png": "", "https://cdn.example.test/a/logo.png?x=1": "https://cdn.example.test",
		"https://CDN.example.test:8443/l": "https://cdn.example.test:8443", "http://localhost:9000/l": "http://localhost:9000",
		"http://127.0.0.1/l": "http://127.0.0.1", "https://[2001:db8::1]:443/l": "https://[2001:db8::1]:443",
	} {
		if got, err := logoOrigin(value); err != nil || got != want {
			t.Errorf("%q: %q %v", value, got, err)
		}
	}
	for _, value := range []string{
		"http://cdn.example.test/l", "ftp://cdn.example.test/l", "data:image/png;base64,AA", "javascript:alert(1)",
		"//cdn.example.test/l", "cdn.example.test/l", "https://a.test;script-src *", "https://a.test/;x",
		"https://a.test 'unsafe-inline'", "https://a.test'", "https://a.test\"", "https://a.test\n", "https://a.test\r\nX: y",
		"https://user@a.test/l", "https://user:pw@a.test/l", "https://*.test/l", "https://a.test,b.test", "https://",
		"https://a_b.test/", "https://ü.test/", "https://%61.test/", "https:a.test", "https://a.test\\@b",
		"https://" + strings.Repeat("a", 3000),
	} {
		if got, err := logoOrigin(value); err == nil {
			t.Errorf("%q was taken as %q", value, got)
		}
	}
}

func TestBrand_ABadAnswerKeepsTheLastGoodPolicy(t *testing.T) {
	var reply atomic.Value // the slow case is still running when the next is set
	set := func(f func(http.ResponseWriter)) { reply.Store(f) }
	odin := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/elsewhere" {
			_, _ = io.WriteString(w, `{"logo_url":""}`)
			return
		}
		if r.URL.Path != "/odin/v1/brand" {
			w.WriteHeader(404)
			return
		}
		reply.Load().(func(http.ResponseWriter))(w)
	}))
	defer odin.Close()
	logo := func(v string) func(http.ResponseWriter) {
		return func(w http.ResponseWriter) { _, _ = io.WriteString(w, `{"name":"x","logo_url":`+v+`}`) }
	}
	s, _ := newTestSite(t, "/", "")
	s.brand = newBrand(odin.URL, s.log)
	if wait := s.brand.client.Timeout; wait <= 0 || wait > 10*time.Second {
		t.Fatalf("a read of the brand waits %v", wait)
	}
	s.brand.client.Timeout = 200 * time.Millisecond
	picture := func() string {
		policy := ask(s.public(), "GET", "/").Header().Get("Content-Security-Policy")
		_, after, _ := strings.Cut(policy, "img-src ")
		value, _, _ := strings.Cut(after, ";")
		return value
	}
	set(logo(`"https://cdn.example.test/logo.png"`))
	if err := s.brand.read(t.Context()); err != nil {
		t.Fatal(err)
	}
	const good = "'self' https://cdn.example.test"
	release := make(chan struct{})
	defer close(release)
	for name, bad := range map[string]func(http.ResponseWriter){
		"status":   func(w http.ResponseWriter) { w.WriteHeader(503); logo(`""`)(w) },
		"redirect": func(w http.ResponseWriter) { w.Header().Set("Location", "/elsewhere"); w.WriteHeader(302) },
		"not json": func(w http.ResponseWriter) { _, _ = io.WriteString(w, "<html>") },
		"no logo":  func(w http.ResponseWriter) { _, _ = io.WriteString(w, `{}`) },
		"not text": logo(`7`),
		"too large": func(w http.ResponseWriter) {
			_, _ = io.WriteString(w, `{"logo_url":""}`+strings.Repeat(" ", largestBrand))
		},
		"slow": func(w http.ResponseWriter) {
			select {
			case <-release:
			case <-time.After(time.Second):
			}
		},
		"injection": logo(`"https://evil.test; script-src *"`),
		"user":      logo(`"https://a@evil.test/"`),
		"newline":   logo(`"https://evil.test\n"`),
	} {
		set(bad)
		if err := s.brand.read(t.Context()); err == nil {
			t.Errorf("%s: taken", name)
		}
		if got := picture(); got != good {
			t.Errorf("%s: img-src %q", name, got)
		}
	}
	set(logo(`""`))
	if err := s.brand.read(t.Context()); err != nil || picture() != "'self'" {
		t.Errorf("an empty logo: %v %q", err, picture())
	}
	odin.Close()
	if s.brand.read(t.Context()) == nil {
		t.Error("unreachable: taken")
	}
}

func TestLog_NoPathAndNoQuery(t *testing.T) {
	s, out := newTestSite(t, "/", "")
	ask(s.public(), "GET", "/reset?token=SECRET-TOKEN")
	ask(s.public(), "GET", "/users/SECRET-PATH")
	ask(s.internal(), "GET", "/_mail/SECRET-NAME?lang=SECRET-LANG")
	if got := out.String(); strings.Contains(got, "SECRET") || !strings.Contains(got, `"route":"index"`) {
		t.Errorf("log: %s", got)
	}
}

func TestServer_Limits(t *testing.T) {
	s, _ := newTestSite(t, "/", "")
	server := newServer(s.public())
	if server.ReadHeaderTimeout <= 0 || server.ReadTimeout <= 0 || server.WriteTimeout <= 0 || server.IdleTimeout <= 0 {
		t.Fatal("a listener without a time limit")
	}
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	go func() { _ = server.Serve(l) }()
	defer func() { _ = server.Close() }()
	r, _ := http.NewRequest("GET", "http://"+l.Addr().String()+"/", nil)
	r.Header.Set("X-Large", strings.Repeat("a", 64<<10))
	res, err := http.DefaultClient.Do(r)
	if err != nil {
		t.Fatal(err)
	}
	_ = res.Body.Close()
	if res.StatusCode != http.StatusRequestHeaderFieldsTooLarge {
		t.Errorf("a large header: %d", res.StatusCode)
	}
}

func TestOptions(t *testing.T) {
	for _, args := range [][]string{{}, {"-files=x", "-base=console"}, {"-files=x", "-base=/console"},
		{"-files=x", "-frame-preview=/"}, {"-files=x", "-base=/console/", "-frame-preview=/_preview/"},
		{"-files=x", "-odin=odin:8080"}, {"-files=x", "-brand-every=0"}} {
		if _, err := parse(args); err == nil {
			t.Errorf("%v was taken", args)
		}
	}
	if o, err := parse([]string{"-files=x"}); err != nil || o.listen != ":8080" || o.internal != ":8081" || o.every != time.Minute {
		t.Errorf("%+v %v", o, err)
	}
}

// The built program: it serves although Odin never answers, and SIGTERM ends it cleanly.
func TestProgram_StopsOnSIGTERM(t *testing.T) {
	files, mail := folder(t)
	program := filepath.Join(t.TempDir(), "serve")
	if out, err := exec.Command("go", "build", "-o", program, ".").CombinedOutput(); err != nil {
		t.Fatalf("%v: %s", err, out)
	}
	hold := make(chan struct{})
	odin := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { <-hold }))
	defer odin.Close()
	defer close(hold)
	ctx, cancel := context.WithTimeout(t.Context(), 30*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, program, "-files="+files, "-mail="+mail, "-listen=127.0.0.1:0",
		"-internal=127.0.0.1:0", "-odin="+odin.URL)
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	lines := bufio.NewScanner(stdout)
	var address string
	for address == "" && lines.Scan() {
		if _, after, ok := strings.Cut(lines.Text(), `"public":"`); ok {
			address, _, _ = strings.Cut(after, `"`)
		}
	}
	res, err := http.Get("http://" + address + "/")
	if err != nil {
		t.Fatal(err)
	}
	_ = res.Body.Close()
	if err := cmd.Process.Signal(syscall.SIGTERM); err != nil {
		t.Fatal(err)
	}
	for lines.Scan() {
	}
	if err := cmd.Wait(); err != nil {
		t.Fatalf("after SIGTERM: %v", err)
	}
}

// Opening a pipe waits for a writer, so only a plain file is opened.
func TestPublic_OnlyPlainFiles(t *testing.T) {
	s, _ := newTestSite(t, "/", "")
	if err := syscall.Mkfifo(filepath.Join(s.o.files, "pipe"), 0o644); err != nil {
		t.Fatal(err)
	}
	if w := ask(s.public(), "GET", "/pipe"); w.Body.String() != indexPage {
		t.Errorf("%d %q", w.Code, w.Body.String())
	}
}

func TestAnAddressOutsideTheFrontEndSaysSo(t *testing.T) {
	out := httptest.NewRecorder()
	noPage(out, "/console/")
	if out.Code != http.StatusNotFound || !strings.Contains(out.Body.String(), `href="/console/"`) {
		t.Fatalf("%d %s", out.Code, out.Body.String())
	}
}

func TestPublic_ShareLinkPage(t *testing.T) {
	s, _ := newTestSite(t, "/console/", "")
	for _, p := range []string{"/console/shared-trace", "/console/shared-trace/"} {
		w := ask(s.public(), http.MethodGet, p)
		if w.Code != http.StatusOK || w.Header().Get("Referrer-Policy") != "no-referrer" ||
			w.Header().Get("X-Robots-Tag") != "noindex, nofollow, noarchive" || w.Header().Get("Content-Security-Policy") == "" {
			t.Fatal(p, w.Code, w.Header())
		}
	}
	if w := ask(s.public(), http.MethodGet, "/console/traces"); w.Header().Get("Referrer-Policy") != "same-origin" || w.Header().Get("X-Robots-Tag") != "" {
		t.Fatal("another page", w.Header())
	}
}
