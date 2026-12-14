# 9. A/B tests and page figures

[Version française](09-ab-tests.fr.md) · [All chapters](README.md)

**Who**: editors and administrators.

An A/B test shows different versions of a page to different visitors and
counts which version gets more form submissions. The original page keeps its
address. Visitors are split between the original and its **variants**.

## Before you start

- The page must be **published** (see [chapter 5](05-publishing.md)).
- Only one test can run on a page at a time.

## 1. Create a variant

1. Open the page, then its **A/B tests** tab.
2. Click **Create a test variant**. Trefle copies the page (content, form
   and SEO) into a new draft page. The variant has no domain or path of its
   own.
3. Open the variant from the **Variants** list and change what you want to
   test: a title, an image, the button text… (see
   [chapter 4](04-editing-a-page.md)).
4. **Publish** the variant. Only published variants take part in a test.

Click **Create a test variant** again to test more than one alternative.

## 2. Start the test

Back in the original page's **A/B tests** tab, click **Start the test**.
Give the test a name (optional) and confirm. From then on, the page's
visitors are split between the original and its published variants.

The test stores nothing on the visitor's device and sets no cookie. Each
domain explains it on its `/audience-measurement` page (see
[chapter 8](08-consent-and-tagging.md)).

## 3. Read the result

![The A/B experiments list with the running tests banner, status and start date](images/09-ab-tests-list.webp)

![A running test's results: visits and conversions per variant, and the statistical analysis](images/09-ab-tests-results.webp)

Open **Reports → A/B experiments**. The list shows every test, with its
**Status** (**Draft**, **Running**, **Concluded**) and its verdict. Open a
test to see:

- **Results**: visits and conversions of each variant over the chosen
  period. Only totals are shown, never individual visitors.
- **Statistical analysis**, updated every hour (the first one within the
  hour after the start). It gives the **chance to beat the original** and
  the **likely effect**, then a verdict:
  - **Not enough data yet**, with what is still missing;
  - **No clear difference yet**;
  - a trend, *to be confirmed* on a given date;
  - **… is probably better** or **… is probably worse**.

If the analysis warns about an **unusual split of visitors**, the results
aren't reliable: check the test before drawing a conclusion.

Click **Refresh** to update the analysis straight away.

## 4. Conclude

In the original page's **A/B tests** tab:

- **Promote** a variant: its content replaces the original page's. The
  page keeps its address, its leads and its history.
- **Conclude without promoting**: the original page does not change.

The test then shows in the page's **History**. Its figures are frozen.

## Page figures

![Pages Stats: views, submissions and conversion per page over a period](images/09-ab-tests-page-stats.webp)

**Reports → Pages Stats** shows, for each page, **Views**, **Submissions**
and **Conversion** over a period. You can search by title, ID or domain,
open a page's **Chart** (by day, or by hour over seven days at most), and
**Export CSV**.

## Going further

- [Chapter 8: cookie banner, consent and legal pages](08-consent-and-tagging.md)
- [Chapter 10: blog](10-blog.md)
