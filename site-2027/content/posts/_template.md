---
# Copy this file to content/posts/<url-slug>.md (no leading underscore).
# The file name becomes the URL: /blog/<url-slug>
title: Company name builds the thing
date: 2026-11-04            # YYYY-MM-DD, newest first on /blog
summary: One or two plain sentences, 140–160 characters. Shown on /blog, in search results and link previews.
# seoTitle: Keyword First: Hook With a Number   # optional; under 60 chars, main keyword in the first 30
# seoDescription: ✓ Benefit ✓ Benefit. Keyword-rich line. Read more →   # optional; 150–160 chars, for Google and link previews
# shareImage: /img/blog/url-slug/share.jpg     # optional; 1200×630 JPEG for LinkedIn/X/Slack previews
category: Companies         # Companies | Science | Residents | Kobe | News (default News)
author: Nelson Milla        # optional
authorRole: Co-founder      # optional, shown after the name
# interviewee:              # optional, for interviews with a 2026 speaker
#   name: Speaker name
#   speakerId: speaker_id   # from content/speakers-2026.json
company:                    # optional
  name: Company name
  url: https://example.com
  line: What the company does, in one sentence (shown at the end)
cover: /img/blog/url-slug/cover.jpg   # optional; put images in public/img/blog/<url-slug>/
# coverWidth: 1024          # actual pixel dimensions when using the cover for link previews
# coverHeight: 683
coverAlt: What the cover photo shows
coverCredit: Photo by …      # optional, small credit on the hero
# coverPosition: 65% 0%      # optional; where the hero crop anchors (x y), default centre
# coverLayout: speaker      # optional; photo to the right of the title, above it on mobile
tags: [Founders, Demo Day]  # optional
# updated: 2026-11-05       # optional; last real edit (search engines read it)
draft: true                 # true = visible in `npm run dev` only
---

Write the post in Markdown. GitHub-flavoured: tables, ~~strikethrough~~, autolinks.

## A section heading

An image on its own line becomes a numbered, wide figure; the quoted text is its caption:

![What it shows](/img/blog/url-slug/photo.jpg "Caption · Photo credit")

> A pull quote from the founder.
>
> — Name, Role
