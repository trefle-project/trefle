# Contract: WordPress (WXR) import

## Admin flow

1. Admin opens **Blog imports → New**, picks a domain (blog must be on) and
   uploads the `.xml` file exported from WordPress (*Tools → Export → All
   content*). Limit 50 MB.
2. Trefle checks the file before queueing: XML, `<rss>` root, WXR namespace
   `http://wordpress.org/export/1.x/`, at least one `<item>`. Otherwise the
   upload is refused: « Ce fichier n'est pas un export WordPress (fichier .xml
   obtenu par Outils → Exporter). » — nothing is created (US2 scenario 4).
3. **VideoPress videos**: the upload step lists every `[wpvideo <GUID>]` found,
   with its post's title and date, and a field for its new address (YouTube,
   Vimeo, Dailymotion). Empty fields are allowed; each becomes a report line.
4. **Start import** queues the `blogImport` task; the view shows progress and,
   when done, the report. **Cancel** stops between items; what is already
   created stays (drafts) and is listed.
5. **Publish all imported** (on a done import) publishes every article and page
   of that import that is still a draft, in one action, with one revalidation.

## Mapping

| WXR | Trefle |
|---|---|
| `wp:post_type = post`, `wp:status = publish` | article (draft) |
| `wp:post_type = page`, `wp:status = publish` | page, type Free (draft), path = WordPress path |
| `wp:post_type = attachment` | not created; maps `…/attachment/<slug>` → parent article redirect |
| `title` | `title` |
| `wp:post_name` | `slug` (URL-decoded) |
| `wp:post_date_gmt` | `publishedAt` |
| `dc:creator` → `wp:author_display_name` | `authorName` |
| `category domain="category"` (first) | `category` (created if missing, slug = `nicename`) |
| other categories, `post_tag` | listed in the report, not stored |
| `category domain="post_format"` | `format` |
| `excerpt:encoded` | `excerpt` |
| `content:encoded` | `body` (normalised, research R9) |
| `[wpvideo <GUID>]` in content | Embed block with `videoReplacements[guid].url`; none → « vidéo indisponible » note + `missingVideos` line |
| `[youtube <url>]`, bare YouTube URL | Embed block; oEmbed says gone → still kept, `unavailableEmbeds` line |
| `.mp3` attachment / `[audio]` | Media item (audio), audio player in the body |
| `wp:postmeta _thumbnail_id` | `featuredImage` (via the attachment's URL) |
| `wp:post_id`, `link` | `origin.externalId`, `origin.url` |
| `wp:comment` with `wp:comment_approved = 1` | `archivedComments[]` (`comment_author`, `comment_date_gmt`, `comment_content`) |
| `wp:comment_author_email`, `_IP`, `_url` | dropped |
| other statuses (draft, private, trash, pending) | skipped, counted |

Redirects created: `/?p=<post_id>`, `/?page_id=<post_id>`,
`/?cat=<term_id>`, `<article path>/attachment/<slug>`, `/?attachment_id=<id>`
→ parent article.

## Report (JSON, shown as text in the admin)

```text
counts: { articles, pages, categories, comments, images, skipped: { draft, private, trash, other } }
alreadyImported: [ { wpId, title } ]
conflicts:       [ { wpId, title, path, with: "page" | "article" } ]
missingImages:   [ { wpId, title, src, reason } ]
missingVideos:   [ { wpId, title, guid } ]
unavailableEmbeds: [ { wpId, title, url } ]
outsideImages:   [ { wpId, title, src } ]
unknownShortcodes: [ { wpId, title, shortcode } ]
simplified:      [ { wpId, title, what } ]
extraTerms:      [ { wpId, title, terms } ]
```

Every line names the post (title + link to the Trefle draft) so the editor can
act on it.
