package main

import (
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// =============================================================================
// CSV CONTENT PARSING TESTS
// =============================================================================

func TestCleanShareContent_PreservesParagraphBreaks(t *testing.T) {
	// LinkedIn CSV format uses "" followed by newline and "" to separate paragraphs
	input := `First paragraph.""
""Second paragraph.""
""Third paragraph.`

	result := cleanShareContent(input)

	if !strings.Contains(result, "First paragraph.") {
		t.Errorf("Expected 'First paragraph.' in result, got: %s", result)
	}
	if !strings.Contains(result, "Second paragraph.") {
		t.Errorf("Expected 'Second paragraph.' in result, got: %s", result)
	}
	// Paragraphs should be separated by blank lines, not run together
	if strings.Contains(result, "paragraph.Second") {
		t.Errorf("Paragraphs should not run together, got: %s", result)
	}
}

func TestCleanShareContent_PreservesEmojiParagraphs(t *testing.T) {
	input := `🤬You might be outraged at the wrong thing about AI""
""The problem isn't "AI", in general.`

	result := cleanShareContent(input)

	if !strings.Contains(result, "🤬You might be outraged") {
		t.Errorf("Emoji title should be preserved, got: %s", result)
	}
	// Should not run title and next paragraph together
	lines := strings.Split(result, "\n")
	firstLine := strings.TrimSpace(lines[0])
	if strings.Contains(firstLine, "The problem isn't") {
		t.Errorf("First paragraph should not include second paragraph content on same line, got first line: %s", firstLine)
	}
}

func TestCleanShareContent_PreservesQuotesInText(t *testing.T) {
	input := `He said ""hello"" to me.`

	result := cleanShareContent(input)

	if !strings.Contains(result, `"hello"`) {
		t.Errorf("Expected quotes around 'hello', got: %s", result)
	}
}

func TestCleanShareContent_PreservesHashtags(t *testing.T) {
	input := `Some content.""
""#AIEthics #FutureOfWork #Leadership`

	result := cleanShareContent(input)

	if !strings.Contains(result, "#AIEthics") {
		t.Errorf("Hashtags should be preserved, got: %s", result)
	}
}

func TestCleanShareContent_HandlesBulletPoints(t *testing.T) {
	input := `You must:""
""📄 Brief it clearly.""
""🧐 Review its work critically.""
""🧑‍⚖️ Add your expertise.`

	result := cleanShareContent(input)

	if !strings.Contains(result, "You must:") {
		t.Errorf("'You must:' should be preserved, got: %s", result)
	}
	if !strings.Contains(result, "📄 Brief it clearly") {
		t.Errorf("First bullet should be preserved, got: %s", result)
	}
	if !strings.Contains(result, "🧐 Review its work") {
		t.Errorf("Second bullet should be preserved, got: %s", result)
	}
}

func TestCleanShareContent_ComplexPost(t *testing.T) {
	input := `Frustrated your team won't change? The solution starts in the mirror 🪞""
""We've all been there: you want either to change or start a new behaviour.""
""Maybe to be more proactive, more collaborative, more curious - you name it. But the change just doesn't stick.""
""Before you get frustrated, think of this: Are you modelling the behavior you're asking for?""
""#LeadByExample #Leadership`

	result := cleanShareContent(input)

	paragraphCount := len(strings.Split(result, "\n\n"))
	if paragraphCount < 3 {
		t.Errorf("Expected at least 3 paragraph breaks, got %d. Result:\n%s", paragraphCount, result)
	}
	if strings.Contains(result, "mirror 🪞We've") {
		t.Errorf("Title should be separated from next paragraph, got: %s", result)
	}
}

func TestCleanShareContent_RemovesControlCharacters(t *testing.T) {
	input := "Hello\x00World\x1FTest"

	result := cleanShareContent(input)

	if strings.Contains(result, "\x00") || strings.Contains(result, "\x1F") {
		t.Errorf("Control characters should be removed, got: %s", result)
	}
	if !strings.Contains(result, "Hello") || !strings.Contains(result, "World") {
		t.Errorf("Text content should be preserved, got: %s", result)
	}
}

// =============================================================================
// HTML TO MARKDOWN CONVERSION TESTS
// =============================================================================

func TestHtmlToMarkdown_ConvertsParagraphs(t *testing.T) {
	input := `<p>First paragraph.</p><p>Second paragraph.</p>`

	result := htmlToMarkdown(input)

	if strings.Contains(result, "First paragraph.Second") {
		t.Errorf("Paragraphs should be separated, got: %s", result)
	}
	if !strings.Contains(result, "First paragraph.") {
		t.Errorf("First paragraph missing, got: %s", result)
	}
	if !strings.Contains(result, "Second paragraph.") {
		t.Errorf("Second paragraph missing, got: %s", result)
	}
}

func TestHtmlToMarkdown_ConvertsHeaders(t *testing.T) {
	input := `<h1>Main Title</h1><h2>Subtitle</h2><h3>Section</h3>`

	result := htmlToMarkdown(input)

	// H1 is demoted to h2 because the Hugo layout renders the page's H1
	// from the front-matter title; see htmlToMarkdown's header comment.
	if !strings.Contains(result, "## Main Title") {
		t.Errorf("H1 should become '## Main Title', got: %s", result)
	}
	if !strings.Contains(result, "## Subtitle") {
		t.Errorf("H2 should become '## Subtitle', got: %s", result)
	}
	if !strings.Contains(result, "### Section") {
		t.Errorf("H3 should become '### Section', got: %s", result)
	}
}

func TestHtmlToMarkdown_NeverEmitsH1(t *testing.T) {
	input := `<h1>Main Title</h1><h2>Subtitle</h2><h3>Section</h3><h4>Detail</h4>`

	result := htmlToMarkdown(input)

	for _, line := range strings.Split(result, "\n") {
		if strings.HasPrefix(line, "# ") {
			t.Errorf("converted output must not contain an H1 line, got: %q in: %s", line, result)
		}
	}
}

func TestHtmlToMarkdown_ConvertsBold(t *testing.T) {
	input := `<p>This is <strong>bold</strong> text.</p>`

	result := htmlToMarkdown(input)

	if !strings.Contains(result, "**bold**") {
		t.Errorf("Strong should become **bold**, got: %s", result)
	}
}

func TestHtmlToMarkdown_ConvertsItalic(t *testing.T) {
	input := `<p>This is <em>italic</em> text.</p>`

	result := htmlToMarkdown(input)

	if !strings.Contains(result, "*italic*") {
		t.Errorf("Em should become *italic*, got: %s", result)
	}
}

func TestHtmlToMarkdown_ConvertsLinks(t *testing.T) {
	input := `<p>Visit <a href="https://example.com">my site</a> today.</p>`

	result := htmlToMarkdown(input)

	if !strings.Contains(result, "[my site](https://example.com)") {
		t.Errorf("Links should become [text](url), got: %s", result)
	}
}

func TestHtmlToMarkdown_ConvertsUnorderedLists(t *testing.T) {
	input := `<ul><li>First item</li><li>Second item</li><li>Third item</li></ul>`

	result := htmlToMarkdown(input)

	if !strings.Contains(result, "- First item") {
		t.Errorf("List items should become '- item', got: %s", result)
	}
	if !strings.Contains(result, "- Second item") {
		t.Errorf("List items should become '- item', got: %s", result)
	}
}

func TestHtmlToMarkdown_ConvertsBlockquotes(t *testing.T) {
	input := `<blockquote>This is a quote.</blockquote>`

	result := htmlToMarkdown(input)

	if !strings.Contains(result, "> This is a quote.") {
		t.Errorf("Blockquote should become '> quote', got: %s", result)
	}
}

func TestHtmlToMarkdown_ConvertsImages(t *testing.T) {
	input := `<img src="https://example.com/image.jpg" alt="My image">`

	result := htmlToMarkdown(input)

	if !strings.Contains(result, "![My image](https://example.com/image.jpg)") {
		t.Errorf("Images should become ![alt](src), got: %s", result)
	}
}

func TestHtmlToMarkdown_HandlesNestedFormatting(t *testing.T) {
	input := `<p>This has <strong>bold with <em>italic</em> inside</strong>.</p>`

	result := htmlToMarkdown(input)

	if !strings.Contains(result, "bold") || !strings.Contains(result, "italic") {
		t.Errorf("Nested formatting should be preserved, got: %s", result)
	}
}

func TestHtmlToMarkdown_RemovesScriptAndStyle(t *testing.T) {
	input := `<p>Content</p><script>alert('bad')</script><style>.hidden{}</style><p>More content</p>`

	result := htmlToMarkdown(input)

	if strings.Contains(result, "alert") || strings.Contains(result, "hidden") {
		t.Errorf("Script and style should be removed, got: %s", result)
	}
	if !strings.Contains(result, "Content") || !strings.Contains(result, "More content") {
		t.Errorf("Regular content should be preserved, got: %s", result)
	}
}

func TestHtmlToMarkdown_ComplexArticle(t *testing.T) {
	input := `<div><p>The year is 2015. I see myself on a pic.</p><p>But I had to accept it: the pic was not unflattering - I came to terms with it and started running.</p><ul><li><strong>📆 the power of planning</strong>: that would work at multiple levels.</li><li><strong>🏆 sharing my goals</strong>: what's the point of achieving anything big?</li></ul><p>Thanks to <a href="https://example.com" target="_blank">Mikko</a> for sharing!</p></div>`

	result := htmlToMarkdown(input)

	if !strings.Contains(result, "The year is 2015") {
		t.Errorf("First paragraph missing, got: %s", result)
	}
	if !strings.Contains(result, "- **📆 the power of planning**") {
		t.Errorf("List items with bold should be converted, got: %s", result)
	}
	if !strings.Contains(result, "[Mikko](https://example.com)") {
		t.Errorf("Links should be converted, got: %s", result)
	}
}

// =============================================================================
// TITLE CREATION TESTS
// =============================================================================

func TestCreateTitle_HandlesEmoji(t *testing.T) {
	input := "🤬You might be outraged at the wrong thing about AI"

	result := createTitle(input)

	if !strings.HasPrefix(result, "🤬") {
		t.Errorf("Title should preserve leading emoji, got: %s", result)
	}
}

func TestCreateTitle_TruncatesLongTitles(t *testing.T) {
	input := "This is a very long title that should be truncated at some reasonable length to avoid issues"

	result := createTitle(input)

	if len([]rune(result)) > 55 {
		t.Errorf("Title should be truncated, got length %d: %s", len([]rune(result)), result)
	}
}

func TestCreateTitle_EscapesQuotes(t *testing.T) {
	input := `He said "hello" to everyone`

	result := createTitle(input)

	if strings.Contains(result, `"hello"`) && !strings.Contains(result, `\"hello\"`) {
		t.Errorf("Quotes should be escaped, got: %s", result)
	}
}

func TestCreateTitle_RemovesNewlines(t *testing.T) {
	input := "First line\nSecond line\rThird line"

	result := createTitle(input)

	if strings.Contains(result, "\n") || strings.Contains(result, "\r") {
		t.Errorf("Title should not contain newlines, got: %s", result)
	}
}

func TestCreateTitle_UsesFirstLine(t *testing.T) {
	input := "First line is the title\n\nSecond paragraph with more content"

	result := createTitle(input)

	if !strings.Contains(result, "First line is the title") {
		t.Errorf("Title should use first line, got: %s", result)
	}
	if strings.Contains(result, "Second paragraph") {
		t.Errorf("Title should not include second paragraph, got: %s", result)
	}
}

// =============================================================================
// SLUG CREATION TESTS
// =============================================================================

func TestCreateSlug_HandlesEmoji(t *testing.T) {
	input := "🤬You might be outraged"

	result := createSlug(input)

	if strings.Contains(result, "🤬") {
		t.Errorf("Slug should not contain emoji, got: %s", result)
	}
	if !strings.Contains(result, "you-might-be-outraged") {
		t.Errorf("Slug should contain text portion, got: %s", result)
	}
}

func TestCreateSlug_LowercasesText(t *testing.T) {
	input := "Hello World Test"

	result := createSlug(input)

	if result != "hello-world-test" {
		t.Errorf("Slug should be lowercase with dashes, got: %s", result)
	}
}

func TestCreateSlug_RemovesSpecialChars(t *testing.T) {
	input := "What's the deal? It's great!"

	result := createSlug(input)

	if strings.Contains(result, "'") || strings.Contains(result, "?") || strings.Contains(result, "!") {
		t.Errorf("Slug should not contain special chars, got: %s", result)
	}
}

func TestCreateSlug_TruncatesLongSlugs(t *testing.T) {
	input := "This is a very long title that will generate a very long slug that needs to be truncated"

	result := createSlug(input)

	if len(result) > 55 {
		t.Errorf("Slug should be truncated, got length %d: %s", len(result), result)
	}
}

// =============================================================================
// INTEGRATION-STYLE TESTS
// =============================================================================

func TestFullPostProcessing_Share(t *testing.T) {
	csvContent := `🤬You might be outraged at the wrong thing about AI""
""The problem isn't "AI", in general. The problem is how we use it.""
""Too many people treat AI as a peer—an equal collaborator.""
""#AIEthics #Leadership`

	content := cleanShareContent(csvContent)
	title := createTitle(content)
	slug := createSlug(title)

	if strings.Count(content, "\n\n") < 2 {
		t.Errorf("Content should have multiple paragraph breaks, got:\n%s", content)
	}
	if len([]rune(title)) > 55 {
		t.Errorf("Title too long: %s", title)
	}
	if len(slug) == 0 || strings.Contains(slug, " ") {
		t.Errorf("Invalid slug: %s", slug)
	}
}

// Test with the ACTUAL format that Go's CSV reader produces after parsing
func TestCleanShareContent_ActualCSVParsedFormat(t *testing.T) {
	// This is what Go's csv.Reader returns after parsing the LinkedIn CSV
	// The outer quotes are removed, internal "" becomes "
	csvParsedContent := "🤬You might be outraged at the wrong thing about AI\"\n\"\"\n\"The problem isn't \"AI\", in general. The problem, as with most tools, is how we use it.\"\n\"Too many people treat AI as a peer—an equal collaborator.\"\n\"\"\n\"#AIEthics #Leadership"

	content := cleanShareContent(csvParsedContent)

	// Should have paragraph breaks
	if strings.Count(content, "\n\n") < 2 {
		t.Errorf("Content should have multiple paragraph breaks, got:\n%s", content)
	}

	// Title and next paragraph should be separate
	if strings.Contains(content, "AI🤬") || strings.Contains(content, "AIThe") {
		t.Errorf("Paragraphs should be separated, got:\n%s", content)
	}

	// Quotes within text should be preserved
	if !strings.Contains(content, `"AI"`) {
		t.Errorf("Quotes around 'AI' should be preserved, got:\n%s", content)
	}

	// Hashtags should be present
	if !strings.Contains(content, "#AIEthics") {
		t.Errorf("Hashtags should be preserved, got:\n%s", content)
	}
}

func TestFullPostProcessing_Article(t *testing.T) {
	htmlBody := `<p>The year is 2015. I see myself on a pic in the company slack.</p>
<p>But I had to accept it: the pic was not unflattering.</p>
<ul>
<li><strong>📆 the power of planning</strong>: that would work at multiple levels.</li>
<li><strong>🏆 sharing my goals</strong>: what's the point of achieving anything big?</li>
</ul>
<p>Thanks to <a href="https://example.com">Mikko</a> for inspiration!</p>`

	content := htmlToMarkdown(htmlBody)

	if !strings.Contains(content, "The year is 2015") {
		t.Errorf("First paragraph missing")
	}
	if !strings.Contains(content, "- **📆 the power of planning**") {
		t.Errorf("List items should be converted to markdown, got:\n%s", content)
	}
	if !strings.Contains(content, "[Mikko](https://example.com)") {
		t.Errorf("Links should be converted to markdown, got:\n%s", content)
	}
	if !strings.Contains(content, "**") {
		t.Errorf("Bold should be converted to markdown, got:\n%s", content)
	}
}

func headingLines(md string) []string {
	var out []string
	for _, line := range strings.Split(md, "\n") {
		l := strings.TrimSpace(line)
		if strings.HasPrefix(l, "#") {
			out = append(out, l)
		}
	}
	return out
}

func TestHtmlToMarkdown_NormalisesTopLevelHeading(t *testing.T) {
	cases := []struct {
		name string
		in   string
		want []string
	}{
		{
			name: "min h3 shifts to h2",
			in:   `<p>Intro.</p><h3>First section</h3><p>Body.</p><h4>Detail</h4>`,
			want: []string{"## First section", "### Detail"},
		},
		{
			name: "min h4 shifts to h2",
			in:   `<h4>Deep start</h4><p>text</p>`,
			want: []string{"## Deep start"},
		},
		{
			name: "min h1 unchanged legacy",
			in:   `<h1>Title in body</h1><h3>Section</h3>`,
			want: []string{"## Title in body", "### Section"},
		},
		{
			name: "no headings",
			in:   `<p>no headings here</p>`,
			want: []string{},
		},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got := headingLines(htmlToMarkdown(c.in))
			if len(got) != len(c.want) {
				t.Fatalf("heading lines mismatch:\nwant %v\n got %v\nfull output:\n%s", c.want, got, htmlToMarkdown(c.in))
			}
			for i, w := range c.want {
				if got[i] != w {
					t.Errorf("heading %d: want %q, got %q", i, w, got[i])
				}
			}
		})
	}
}

func TestHtmlToMarkdown_StripsMalformedLinkedInCoverAndDeadMentions(t *testing.T) {
	input := `<img src="https://media.licdn.com/mediaD4D12AQGpqiqocFEPFw" alt="Cover">
<p>Read <a href="https://www.linkedin.com/feed/?nis=true#"><strong>Rory Sutherland</strong></a> and <a href="https://example.com">real link</a>&#8203;.</p>`
	// Inject literal U+200B as LinkedIn exports do
	input = strings.ReplaceAll(input, "&#8203;", "\u200b")

	result := htmlToMarkdown(input)

	if strings.Contains(result, "media.licdn.com") {
		t.Errorf("Malformed LinkedIn cover URL should be stripped, got: %s", result)
	}
	if strings.Contains(result, "linkedin.com/feed/?nis=true") {
		t.Errorf("Broken LinkedIn mention link should be unwrapped, got: %s", result)
	}
	if !strings.Contains(result, "**Rory Sutherland**") {
		t.Errorf("Mention text should be preserved, got: %s", result)
	}
	if !strings.Contains(result, "[real link](https://example.com)") {
		t.Errorf("Real links should be preserved, got: %s", result)
	}
	if strings.Contains(result, "\u200b") {
		t.Errorf("Zero-width spaces should be stripped, got: %q", result)
	}
}

func TestProcessArticleFile_DetectsDraftAndExtractsPulseURL(t *testing.T) {
	dir := t.TempDir()

	draftHTML := `<html><head><title>Half written</title></head><body><p class="created">Created on 2024-06-22 10:12</p><p>Unfinished sentence and a</p></body></html>`
	draftPath := filepath.Join(dir, "2024-06-22 10:12:21.0-Half written.html")
	if err := os.WriteFile(draftPath, []byte(draftHTML), 0644); err != nil {
		t.Fatal(err)
	}
	draftPost, err := processArticleFile(draftPath)
	if err != nil {
		t.Fatalf("processArticleFile(draft) failed: %v", err)
	}
	if !draftPost.IsDraft {
		t.Errorf("Expected unpublished article to be marked IsDraft=true")
	}

	pubHTML := `<html><head><title>Published&#x200b; Post</title></head><body><h1><a href="https://www.linkedin.com/pulse/published-post">Published Post</a></h1><p class="published">Published on 2025-07-30 20:08</p><p>Body text.</p></body></html>`
	pubHTML = strings.ReplaceAll(pubHTML, "&#x200b;", "\u200b")
	pubPath := filepath.Join(dir, "published-post.html")
	if err := os.WriteFile(pubPath, []byte(pubHTML), 0644); err != nil {
		t.Fatal(err)
	}
	pubPost, err := processArticleFile(pubPath)
	if err != nil {
		t.Fatalf("processArticleFile(published) failed: %v", err)
	}
	if pubPost.IsDraft {
		t.Errorf("Expected published article to have IsDraft=false")
	}
	if pubPost.URL != "https://www.linkedin.com/pulse/published-post" {
		t.Errorf("Expected Pulse URL extracted to post.URL, got %q", pubPost.URL)
	}
	if strings.Contains(pubPost.Content, "## [Published Post]") {
		t.Errorf("Duplicate leading Pulse H1 should be stripped from body, got: %s", pubPost.Content)
	}
	if strings.Contains(pubPost.Title, "\u200b") {
		t.Errorf("Zero-width spaces should be stripped from title, got: %q", pubPost.Title)
	}
}

func TestBuildFrontmatter_NoDefaultProfessionalCategoryAndRespectsDraft(t *testing.T) {
	post := LinkedInPost{
		Date:        time.Date(2025, 7, 30, 20, 8, 0, 0, time.UTC),
		Title:       "Test",
		ContentType: "article",
		IsDraft:     true,
	}
	fm := buildFrontmatter(post, "", "create")
	if strings.Contains(fm, "Professional") {
		t.Errorf("Frontmatter must not inject catch-all 'Professional' category, got:\n%s", fm)
	}
	if !strings.Contains(fm, "draft = true") {
		t.Errorf("Frontmatter should mark unpublished draft as draft = true, got:\n%s", fm)
	}
}

func TestBuildFrontmatter_PreservesDescriptionAndOriginalURL(t *testing.T) {
	oldFM := `title = "Old"
description = "Curated editorial description."
date = "2024-03-03T18:08:00Z"
draft = false
tags = ["linkedin", "imported", "article"]
categories = ["Human Systems"]
layout = "blog"
originalURL = "https://www.linkedin.com/pulse/existing-url"`

	post := LinkedInPost{
		Date:        time.Date(2024, 3, 3, 18, 8, 0, 0, time.UTC),
		Title:       "Old",
		ContentType: "article",
		URL:         "", // no Pulse URL in re-import
	}
	fm := buildFrontmatter(post, oldFM, "update")
	if !strings.Contains(fm, `description = "Curated editorial description."`) {
		t.Errorf("Expected editorial description to be preserved, got:\n%s", fm)
	}
	if !strings.Contains(fm, `originalURL = "https://www.linkedin.com/pulse/existing-url"`) {
		t.Errorf("Expected existing originalURL to be preserved when import has none, got:\n%s", fm)
	}
}

func TestFindExistingPost_MatchesLegacyCreatedDateAndHash(t *testing.T) {
	dir := t.TempDir()
	html := `<html><head><title>Garden</title></head><body><h1><a href="https://www.linkedin.com/pulse/garden">Garden</a></h1><p class="created">Created on 2024-06-21 10:12</p><p class="published">Published on 2024-06-22 10:12</p><p>Body text.</p></body></html>`
	p := filepath.Join(dir, "garden.html")
	if err := os.WriteFile(p, []byte(html), 0644); err != nil {
		t.Fatal(err)
	}
	post, err := processArticleFile(p)
	if err != nil {
		t.Fatalf("processArticleFile failed: %v", err)
	}
	post.ContentHash = generateContentHash(post.Content)

	// Legacy file indexed under CreatedDate (2024-06-21) with no originalURL
	idxByDate := &PostIndex{
		ByURL:      map[string]string{},
		ByHash:     map[string]string{},
		ByDateSlug: map[string]string{"2024-06-21-garden": "content/blog/2024-06-21-garden.md"},
	}
	if got := findExistingPost(*post, idxByDate); got != "content/blog/2024-06-21-garden.md" {
		t.Errorf("Expected legacy created-date match, got %q", got)
	}

	// Legacy file indexed under pre-cleanup content hash
	idxByLegacyHash := &PostIndex{
		ByURL:      map[string]string{},
		ByHash:     map[string]string{post.LegacyContentHash: "content/blog/2024-06-21-garden.md"},
		ByDateSlug: map[string]string{},
	}
	if got := findExistingPost(*post, idxByLegacyHash); got != "content/blog/2024-06-21-garden.md" {
		t.Errorf("Expected legacy contentHash match, got %q", got)
	}
}

func TestLocalizeArticleImages_DeterministicSlotsAndPersistsOnUpdate(t *testing.T) {
	origGet := httpGet
	defer func() { httpGet = origGet }()

	imgFail := "https://media.licdn.com/dms/image/v2/fail/img.png"
	imgOK := "https://media.licdn.com/dms/image/v2/ok/img.png"

	httpGet = func(u string) (*http.Response, error) {
		if u == imgOK {
			return &http.Response{
				StatusCode: http.StatusOK,
				Header:     http.Header{"Content-Type": []string{"image/png"}},
				Body:       io.NopCloser(strings.NewReader("PNGDATA")),
			}, nil
		}
		return &http.Response{
			StatusCode: http.StatusForbidden,
			Header:     http.Header{},
			Body:       io.NopCloser(strings.NewReader("")),
		}, nil
	}

	projectRoot := t.TempDir()
	imagesPath := filepath.Join(projectRoot, "static", "images", "linkedin")
	blogDir := filepath.Join(projectRoot, "content", "blog")
	if err := os.MkdirAll(imagesPath, 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(blogDir, 0755); err != nil {
		t.Fatal(err)
	}

	// Simulate listed image 0 failing and listed image 1 succeeding (slot 1 already exists)
	existingListed := filepath.Join(imagesPath, "2025-07-30-sample-2.png")
	if err := os.WriteFile(existingListed, []byte("LISTED"), 0644); err != nil {
		t.Fatal(err)
	}

	post := LinkedInPost{
		Date:        time.Date(2025, 7, 30, 12, 0, 0, 0, time.UTC),
		Title:       "Sample",
		ContentType: "article",
		ImageURLs:   []string{"https://example.com/a.png", "https://example.com/b.png"},
		LocalImages: []string{"/images/linkedin/2025-07-30-sample-2.png"},
		Content:     "Intro\n\n![bad](" + imgFail + ")\n\n![good](" + imgOK + ")\n\nOutro",
	}

	localizeArticleImages(&post, imagesPath)

	if strings.Contains(post.Content, imgFail) {
		t.Errorf("Unreachable image should be stripped from post.Content, got:\n%s", post.Content)
	}
	if strings.Contains(post.Content, imgOK) {
		t.Errorf("Reachable image should be rewritten to local path, got:\n%s", post.Content)
	}
	localGood := post.ImageReplacements[imgOK]
	if localGood == "" || localGood == "/images/linkedin/2025-07-30-sample-2.png" {
		t.Errorf("Expected unique local path not colliding with listed slot, got %q", localGood)
	}

	// Verify updateHugoPost rewrites the retained body on disk while keeping editorial prose
	relPath := filepath.Join("content", "blog", "2025-07-30-sample.md")
	existingFile := "+++\ntitle = \"Sample\"\ndescription = \"Keep me\"\ndate = \"2025-07-30T12:00:00Z\"\ndraft = false\ntags = [\"linkedin\", \"imported\", \"article\"]\nlayout = \"blog\"\n+++\n\nCustom editorial intro.\n\n![bad](" + imgFail + ")\n\n![good](" + imgOK + ")\n"
	if err := os.WriteFile(filepath.Join(projectRoot, relPath), []byte(existingFile), 0644); err != nil {
		t.Fatal(err)
	}

	if err := updateHugoPost(projectRoot, post, relPath, "update"); err != nil {
		t.Fatalf("updateHugoPost failed: %v", err)
	}
	updatedBytes, err := os.ReadFile(filepath.Join(projectRoot, relPath))
	if err != nil {
		t.Fatal(err)
	}
	updated := string(updatedBytes)
	if !strings.Contains(updated, "Custom editorial intro.") {
		t.Errorf("Expected editorial body edits to be preserved, got:\n%s", updated)
	}
	if strings.Contains(updated, "media.licdn.com") {
		t.Errorf("Expected expiring media.licdn.com URLs to be rewritten/stripped in updated file, got:\n%s", updated)
	}
	if !strings.Contains(updated, "![good]("+localGood+")") {
		t.Errorf("Expected localized image path %q in updated body, got:\n%s", localGood, updated)
	}
}
