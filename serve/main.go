// Command serve is the container of a front end of Odin: the built files on a public listener, and
// health and mail templates on an internal one.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"
)

type options struct {
	files, base, mail, preview, odin string
	listen, internal                 string
	every                            time.Duration
}

func parse(args []string) (options, error) {
	var o options
	f := flag.NewFlagSet("serve", flag.ContinueOnError)
	f.StringVar(&o.files, "files", "", "folder of the built files (required)")
	f.StringVar(&o.base, "base", "/", "path the files are served under, beginning and ending with /")
	f.StringVar(&o.mail, "mail", "", "folder of the built mail templates; empty: none")
	f.StringVar(&o.preview, "frame-preview", "", "path that pages of this origin may frame; empty: none")
	f.StringVar(&o.listen, "listen", ":8080", "public listener")
	f.StringVar(&o.internal, "internal", ":8081", "internal listener")
	f.StringVar(&o.odin, "odin", "", "internal address of Odin, for the brand; empty: none")
	f.DurationVar(&o.every, "brand-every", 60*time.Second, "how often the brand is read")
	if err := f.Parse(args); err != nil {
		return o, err
	}
	switch {
	case o.files == "":
		return o, errors.New("-files is required")
	case !strings.HasPrefix(o.base, "/") || !strings.HasSuffix(o.base, "/"):
		return o, errors.New("-base begins and ends with /")
	case o.preview != "" && (!strings.HasPrefix(o.preview, o.base) || !strings.HasSuffix(o.preview, "/") || o.preview == o.base):
		return o, errors.New("-frame-preview is a folder under -base")
	case o.every <= 0:
		return o, errors.New("-brand-every is more than zero")
	}
	if o.odin != "" {
		u, err := url.Parse(o.odin)
		if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
			return o, errors.New("-odin is an http or https address")
		}
	}
	return o, nil
}

// newServer bounds what a slow or greedy client can hold.
func newServer(h http.Handler) *http.Server {
	return &http.Server{
		Handler:           h,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
		MaxHeaderBytes:    16 << 10,
		ErrorLog:          slog.NewLogLogger(slog.NewTextHandler(os.Stderr, nil), slog.LevelWarn),
	}
}

// run serves until ctx ends, then lets the requests under way finish. ready is told the addresses.
func run(ctx context.Context, o options, log *slog.Logger, ready func(public, internal net.Addr)) error {
	s, err := newSite(o, log)
	if err != nil {
		return err
	}
	defer s.close()
	public, err := net.Listen("tcp", o.listen)
	if err != nil {
		return err
	}
	internal, err := net.Listen("tcp", o.internal)
	if err != nil {
		_ = public.Close()
		return err
	}
	servers := []*http.Server{newServer(s.public()), newServer(s.internal())}
	failed := make(chan error, len(servers))
	for i, l := range []net.Listener{public, internal} {
		go func() { failed <- servers[i].Serve(l) }()
	}
	// Apart from the requests: an Odin that does not answer delays nothing.
	if o.odin != "" {
		go s.brand.watch(ctx, o.every)
	}
	log.Info("serving", "service", "serve", "public", public.Addr().String(), "internal", internal.Addr().String())
	if ready != nil {
		ready(public.Addr(), internal.Addr())
	}
	select {
	case <-ctx.Done():
	case err = <-failed:
	}
	stop, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	for _, server := range servers {
		if e := server.Shutdown(stop); e != nil && err == nil {
			err = e
		}
	}
	return err
}

func main() {
	o, err := parse(os.Args[1:])
	if err != nil {
		fmt.Fprintln(os.Stderr, "serve:", err)
		os.Exit(2)
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(ctx, o, log, nil); err != nil {
		log.Error("stopped", "service", "serve", "error", err.Error())
		os.Exit(1)
	}
}
