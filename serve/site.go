package main

import (
	"bytes"
	"crypto/rand"
	"html"
	"io"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"path"
	"strings"
	"time"
)

type site struct {
	o     options
	log   *slog.Logger
	files *os.Root // no name and no link leads out of it
	mail  mails
	brand *brand
}

func newSite(o options, log *slog.Logger) (*site, error) {
	files, err := os.OpenRoot(o.files)
	if err != nil {
		return nil, err
	}
	s := &site{o: o, log: log, files: files, brand: newBrand(o.odin, log)}
	if _, err := s.read("index.html"); err != nil {
		s.close()
		return nil, err
	}
	if o.mail != "" {
		root, err := os.OpenRoot(o.mail)
		if err != nil {
			s.close()
			return nil, err
		}
		defer func() { _ = root.Close() }()
		if s.mail, err = loadMails(root); err != nil {
			s.close()
			return nil, err
		}
	}
	return s, nil
}

func (s *site) close() { _ = s.files.Close() }

// read gives a plain file of the folder, and nothing for a directory or a link that leaves it.
func (s *site) read(name string) ([]byte, error) {
	// Looked at before it is opened: opening a pipe would wait for ever.
	info, err := s.files.Stat(name)
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() {
		return nil, fs.ErrNotExist
	}
	f, err := s.files.Open(name)
	if err != nil {
		return nil, err
	}
	defer func() { _ = f.Close() }()
	return io.ReadAll(f)
}

// Given here: an empty image has no table of types, and with nosniff a wrong one is not run.
var types = map[string]string{
	".css":         "text/css; charset=utf-8",
	".html":        "text/html; charset=utf-8",
	".ico":         "image/x-icon",
	".jpg":         "image/jpeg",
	".js":          "text/javascript; charset=utf-8",
	".json":        "application/json; charset=utf-8",
	".mjs":         "text/javascript; charset=utf-8",
	".png":         "image/png",
	".svg":         "image/svg+xml",
	".txt":         "text/plain; charset=utf-8",
	".wasm":        "application/wasm",
	".webmanifest": "application/manifest+json",
	".webp":        "image/webp",
	".woff":        "font/woff",
	".woff2":       "font/woff2",
}

// refused says whether a path is not to be looked up at all.
func refused(r *http.Request) bool {
	raw := strings.ToLower(r.URL.EscapedPath())
	// An encoded slash is one name to whatever stands in front and two to us.
	if strings.Contains(raw, "%2f") {
		return true
	}
	p := r.URL.Path
	if !strings.HasPrefix(p, "/") || strings.Contains(p, "//") || strings.ContainsAny(p, "\\\x00") {
		return true
	}
	for part := range strings.SplitSeq(p, "/") {
		// "..", "." and every dot file.
		if strings.HasPrefix(part, ".") {
			return true
		}
	}
	return strings.HasSuffix(strings.ToLower(p), ".map")
}

type recorder struct {
	http.ResponseWriter
	status, size int
	route        string
}

func (r *recorder) WriteHeader(status int) {
	r.status = status
	r.ResponseWriter.WriteHeader(status)
}

func (r *recorder) Write(b []byte) (int, error) {
	n, err := r.ResponseWriter.Write(b)
	r.size += n
	return n, err
}

// wrap gives every answer its headers, faults included, refuses other methods and writes one line.
// The line names the kind of request and never the path or the query.
func (s *site) wrap(listener string, next func(*recorder, *http.Request)) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &recorder{ResponseWriter: w, status: http.StatusOK, route: "refused"}
		id := rand.Text()
		h := w.Header()
		ancestors := "'none'"
		if listener == "public" && s.o.preview != "" && strings.HasPrefix(r.URL.Path, s.o.preview) && !refused(r) {
			ancestors = "'self'"
		}
		h.Set("Content-Security-Policy", policy(s.brand.logo(), ancestors))
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "same-origin")
		h.Set("Cache-Control", "no-store")
		defer func() {
			if recover() != nil {
				rec.route = "fault"
				http.Error(rec, "internal error", http.StatusInternalServerError)
			}
			s.log.Info("request", "service", "serve", "request_id", id, "listener", listener, "caller", "anonymous", "route", rec.route,
				"status", rec.status, "duration_ms", time.Since(start).Milliseconds(), "size", rec.size)
		}()
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			h.Set("Allow", "GET, HEAD")
			http.Error(rec, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		next(rec, r)
	})
}

func (s *site) public() http.Handler {
	return s.wrap("public", func(w *recorder, r *http.Request) {
		p := r.URL.Path
		// What belongs to the internal listener is not here, not even as a page of the front end.
		if refused(r) || p == "/healthz" || p == "/readyz" || p == "/_mail" || strings.HasPrefix(p, "/_mail/") {
			http.Error(w, "not found", http.StatusNotFound)
			return
		}
		if p+"/" == s.o.base {
			w.route = "base"
			http.Redirect(w, r, s.o.base, http.StatusMovedPermanently)
			return
		}
		name, under := strings.CutPrefix(p, s.o.base)
		if !under {
			// A person who typed the address is told so in words, with the way on.
			if strings.Contains(r.Header.Get("Accept"), "text/html") {
				noPage(w, s.o.base)
			} else {
				http.Error(w, "not found", http.StatusNotFound)
			}
			return
		}
		asset := strings.HasPrefix(name, "assets/")
		if name != "" && name != "index.html" && !strings.HasSuffix(name, "/") {
			if body, err := s.read(name); err == nil {
				w.route = "file"
				cache := "no-cache"
				if asset {
					// The name holds a hash of the content.
					w.route, cache = "asset", "public, max-age=31536000, immutable"
				}
				s.content(w, r, name, cache, body)
				return
			}
		}
		if asset {
			// A script that is gone is not a page.
			http.Error(w, "not found", http.StatusNotFound)
			return
		}
		body, err := s.read("index.html")
		// The page of a share link is read by people without an account: no search engine keeps it, and nothing
		// says to another site where the reader came from.
		if strings.TrimSuffix(name, "/") == "shared-trace" {
			w.Header().Set("Referrer-Policy", "no-referrer")
			w.Header().Set("X-Robots-Tag", "noindex, nofollow, noarchive")
		}
		if err != nil {
			w.route = "fault"
			http.Error(w, "internal error", http.StatusInternalServerError)
			return
		}
		w.route = "index"
		s.content(w, r, "index.html", "no-store", body)
	})
}

func (s *site) content(w http.ResponseWriter, r *http.Request, name, cache string, body []byte) {
	kind, ok := types[strings.ToLower(path.Ext(name))]
	if !ok {
		kind = "application/octet-stream"
	}
	w.Header().Set("Content-Type", kind)
	w.Header().Set("Cache-Control", cache)
	http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(body))
}

func (s *site) internal() http.Handler {
	return s.wrap("internal", func(w *recorder, r *http.Request) {
		switch p := r.URL.Path; {
		case p == "/healthz":
			w.route = "healthz"
			_, _ = io.WriteString(w, "ok\n")
		case p == "/readyz":
			w.route = "readyz"
			// What it needs is its files; the brand is not needed to serve them.
			if _, err := s.read("index.html"); err != nil {
				http.Error(w, "not ready", http.StatusServiceUnavailable)
				return
			}
			_, _ = io.WriteString(w, "ok\n")
		default:
			name, under := strings.CutPrefix(p, "/_mail/")
			w.route = "mail"
			if refused(r) || !under || !s.mail.serve(w, r, name) {
				w.route = "refused"
				http.Error(w, "not found", http.StatusNotFound)
			}
		}
	})
}

// noPage answers an address that is no part of the front end. The page is all words and one link: the
// content policy allows no style of its own, and base is the installation's own setting.
func noPage(w http.ResponseWriter, base string) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(http.StatusNotFound)
	_, _ = io.WriteString(w, `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>There is no such page</title>
<h1>There is no such page</h1>
<p>The address may be mistyped.</p>
<p><a href="`+html.EscapeString(base)+`">Go to the start</a></p>
</html>
`)
}
