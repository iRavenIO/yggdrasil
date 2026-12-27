package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync/atomic"
	"time"
)

const (
	largestBrand = 64 << 10
	brandWait    = 5 * time.Second
)

// policy is the content security policy of every page. logo is one more origin for
// pictures, or empty.
func policy(logo, ancestors string) string {
	images := "'self'"
	if logo != "" {
		images += " " + logo
	}
	return "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src " + images +
		"; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors " + ancestors
}

var (
	// What may stand in a source of the policy: nothing that ends a directive or begins another value.
	hostPort = regexp.MustCompile(`^([a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*|\[[0-9a-f:]+\])(:[0-9]{1,5})?$`)
	errLogo  = errors.New("the logo's address cannot be in the policy")
)

// logoOrigin is the origin to allow for the logo: empty for none and for a path of this installation.
func logoOrigin(value string) (string, error) {
	if value == "" {
		return "", nil
	}
	if len(value) > 2048 || strings.ContainsAny(value, " ;,'\"\\") ||
		strings.ContainsFunc(value, func(r rune) bool { return r <= 0x20 || r >= 0x7f }) {
		return "", errLogo
	}
	if strings.HasPrefix(value, "/") && !strings.HasPrefix(value, "//") {
		return "", nil
	}
	u, err := url.Parse(value)
	if err != nil || u.User != nil || u.Opaque != "" {
		return "", errLogo
	}
	host := strings.ToLower(u.Host)
	local := u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1"
	if (u.Scheme != "https" && (u.Scheme != "http" || !local)) || !hostPort.MatchString(host) {
		return "", errLogo
	}
	return u.Scheme + "://" + host, nil
}

// brand keeps the origin of the logo from the last good answer of Odin.
type brand struct {
	address string
	client  *http.Client
	log     *slog.Logger
	origin  atomic.Pointer[string]
}

func newBrand(odin string, log *slog.Logger) *brand {
	return &brand{
		address: strings.TrimRight(odin, "/") + "/odin/v1/brand",
		client: &http.Client{
			Timeout: brandWait,
			// A redirect is not the brand.
			CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		},
		log: log,
	}
}

func (b *brand) logo() string {
	if at := b.origin.Load(); at != nil {
		return *at
	}
	return ""
}

// read asks once. On any fault the last good origin stays.
func (b *brand) read(ctx context.Context) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, b.address, nil)
	if err != nil {
		return errors.New("address")
	}
	res, err := b.client.Do(req)
	if err != nil {
		return errors.New("unreachable")
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		return errors.New("status")
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, largestBrand+1))
	if err != nil || len(body) > largestBrand {
		return errors.New("size")
	}
	var answer struct {
		LogoURL *string `json:"logo_url"`
	}
	if json.Unmarshal(body, &answer) != nil || answer.LogoURL == nil {
		return errors.New("form")
	}
	origin, err := logoOrigin(*answer.LogoURL)
	if err != nil {
		return errors.New("logo")
	}
	b.origin.Store(&origin)
	return nil
}

func (b *brand) watch(ctx context.Context, every time.Duration) {
	tick := time.NewTicker(every)
	defer tick.Stop()
	for {
		// The reason is a word of ours: nothing of the answer is logged.
		if err := b.read(ctx); err != nil && ctx.Err() == nil {
			b.log.Warn("brand not read", "service", "serve", "reason", err.Error())
		}
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
		}
	}
}
