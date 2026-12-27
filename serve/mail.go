package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"regexp"
	"strings"
)

// Odin's mail service takes no larger answer.
const largestMail = 256 << 10

var (
	mailName = regexp.MustCompile(`^[a-z0-9_]{1,64}$`)
	language = regexp.MustCompile(`^[a-z]{2,3}$`)
	entity   = regexp.MustCompile(`^"[A-Za-z0-9]{1,128}"$`)
)

type answer struct {
	body []byte
	etag string
}

type mails struct {
	fallback string
	by       map[string]map[string]answer // mail, then language
}

// loadMails reads at start what scripts/build-mail.mjs wrote, so that a request touches no file.
func loadMails(root *os.Root) (mails, error) {
	var index struct {
		Default string                       `json:"default"`
		ETags   map[string]map[string]string `json:"etags"`
	}
	raw, err := root.ReadFile("index.json")
	if err != nil {
		return mails{}, err
	}
	if err := json.Unmarshal(raw, &index); err != nil {
		return mails{}, fmt.Errorf("index.json: %w", err)
	}
	m := mails{fallback: index.Default, by: map[string]map[string]answer{}}
	for mail, languages := range index.ETags {
		if !mailName.MatchString(mail) {
			return mails{}, errors.New("index.json: a name that is no mail")
		}
		m.by[mail] = map[string]answer{}
		for lang, etag := range languages {
			if !language.MatchString(lang) || !entity.MatchString(etag) {
				return mails{}, errors.New("index.json: a language or an ETag that is none")
			}
			body, err := root.ReadFile(mail + "/" + lang + ".json")
			if err != nil {
				return mails{}, err
			}
			if len(body) > largestMail {
				return mails{}, fmt.Errorf("%s/%s.json: too large", mail, lang)
			}
			m.by[mail][lang] = answer{body, etag}
		}
		if _, ok := m.by[mail][m.fallback]; !ok {
			return mails{}, fmt.Errorf("%s: no file in the default language", mail)
		}
	}
	return m, nil
}

// pick takes the first part of the tag in small letters if there is such a file, else the default.
func (m mails) pick(mail, tag string) (answer, bool) {
	languages, ok := m.by[mail]
	if !ok {
		return answer{}, false
	}
	primary, _, _ := strings.Cut(tag, "-")
	if a, ok := languages[strings.ToLower(primary)]; ok {
		return a, true
	}
	return languages[m.fallback], true
}

// matches reads If-None-Match: a list, weak tags and "*" (RFC 9110 section 13.1.2).
func matches(header, etag string) bool {
	for one := range strings.SplitSeq(header, ",") {
		one = strings.TrimSpace(one)
		if one == "*" || strings.TrimPrefix(one, "W/") == etag {
			return true
		}
	}
	return false
}

func (m mails) serve(w http.ResponseWriter, r *http.Request, mail string) bool {
	a, ok := m.pick(mail, r.URL.Query().Get("lang"))
	if !ok {
		return false
	}
	w.Header().Set("ETag", a.etag)
	w.Header().Set("Cache-Control", "no-cache")
	if matches(strings.Join(r.Header.Values("If-None-Match"), ","), a.etag) {
		w.WriteHeader(http.StatusNotModified)
		return true
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if r.Method == http.MethodGet {
		_, _ = w.Write(a.body)
	}
	return true
}
