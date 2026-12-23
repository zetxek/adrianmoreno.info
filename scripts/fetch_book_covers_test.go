package main

import (
	"bytes"
	"image"
	"image/jpeg"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestDownloadImageOnlySavesImages(t *testing.T) {
	var cover bytes.Buffer
	if err := jpeg.Encode(&cover, image.NewRGBA(image.Rect(0, 0, 2, 3)), nil); err != nil {
		t.Fatal(err)
	}

	cases := []struct {
		name string
		body []byte
		want string
	}{
		{"valid", cover.Bytes(), "/images/books/a-book.jpg"},
		{"html", []byte("<html>Sorry</html>"), ""},
		{"truncated", cover.Bytes()[:cover.Len()/2], ""},
		{"empty", nil, ""},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			wd, err := os.Getwd()
			if err != nil {
				t.Fatal(err)
			}
			dir := t.TempDir()
			if err := os.Chdir(dir); err != nil {
				t.Fatal(err)
			}
			defer os.Chdir(wd)

			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				w.Write(c.body)
			}))
			defer srv.Close()

			if got := downloadImage(srv.URL, "A Book"); got != c.want {
				t.Errorf("downloadImage() = %q, want %q", got, c.want)
			}
			_, err = os.Stat(filepath.Join(dir, coverImgDir, "a-book.jpg"))
			if saved := err == nil; saved != (c.want != "") {
				t.Errorf("file saved = %v", saved)
			}
		})
	}
}
