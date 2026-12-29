import {
  ContinueReadingShowcase,
  CrossDeviceShowcase,
  HeroReadingStage,
  NotesHighlightsShowcase,
} from "@/components/landing/landing-showcase";
import {
  Band,
  ClosingCta,
  Faq,
  FeatureList,
  MarketingHero,
  MarketingPage,
  SectionIntro,
  SplitSection,
  StackedSection,
} from "@/components/marketing/marketing-page";
import type { FaqItem } from "@/components/marketing/marketing-page";
import { buildPageMetadata, pageJsonLd } from "@/lib/site";

const TITLE = "Online PDF reader";
const PATH = "/pdf-reader";
const DESCRIPTION =
  "Read PDF books and documents online in the browser. Readshelf remembers your page on every device, with page thumbnails, search, zoom, highlights and notes.";

const FAQ: ReadonlyArray<FaqItem> = [
  {
    question: "Which PDF files can I read?",
    answer:
      "PDFs up to 50 MB each and 250 MB in total. Password-protected PDFs can't be opened. Scanned PDFs open and read fine, but without a text layer they can't be searched or highlighted.",
  },
  {
    question: "Do I need to install anything?",
    answer:
      "No. Readshelf runs in a modern browser on Windows, macOS, Linux, Android and iOS. You can also install it from the browser so it opens like an app.",
  },
  {
    question: "Does it remember my page on other devices?",
    answer:
      "Yes. Your page, highlights, notes and bookmarks follow your account. If another device is further ahead, Readshelf asks before it jumps there.",
  },
  {
    question: "Can I read without an internet connection?",
    answer:
      "Not yet. Opening a book and saving your page need a connection. You can log reading you did elsewhere afterwards.",
  },
  {
    question: "Who can see my files?",
    answer:
      "Only you. Uploaded files are private to your account. A public shelf is off by default, and even when it's on, visitors see only the titles and progress you choose.",
  },
  {
    question: "Can I export my highlights?",
    answer:
      "Yes. Export highlights and notes as Markdown, for Obsidian or Notion, or as CSV. Copy them or download a file, for one book or all of them.",
  },
];

export const metadata = buildPageMetadata({ title: TITLE, path: PATH, description: DESCRIPTION });

export default function PdfReaderPage() {
  return (
    <MarketingPage
      jsonLd={pageJsonLd({ name: TITLE, path: PATH, description: DESCRIPTION, faq: FAQ })}
    >
      <MarketingHero
        eyebrow="PDF reader"
        title={
          <>
            Read PDF books online,{" "}
            <span className="font-serif font-normal tracking-[-0.025em] italic">
              and keep your page.
            </span>
          </>
        }
        lede="Upload your PDFs and read them on any device. Readshelf remembers the page you were on, so long books and papers are easy to come back to."
        facts={["No app to install", "Your page on every device", "Private by default"]}
        secondary={{ href: "/features", label: "All features" }}
        visual={<HeroReadingStage />}
      />

      <Band id="reading" tone="grey">
        <SplitSection
          intro={
            <>
              <SectionIntro label="Reading" title="Find your way around a long PDF.">
                Pages render sharply at any size, on a large monitor or a small phone.
              </SectionIntro>
              <FeatureList
                items={[
                  {
                    title: "Page thumbnails",
                    body: "See every page in a grid and open one with a click, or use the document's own outline.",
                  },
                  {
                    title: "Search",
                    body: "Search the text of the whole document and jump to a result.",
                  },
                  {
                    title: "Zoom and fit",
                    body: "Fit width or fit page, zoom in steps, or pinch to zoom on a phone.",
                  },
                  {
                    title: "Go to a page",
                    body: "Type a page number, scroll, or turn pages with the arrow keys. One or two pages side by side on a wide screen.",
                  },
                  {
                    title: "Back to where you were",
                    body: "After a jump, one button returns you to your page, so a quick look never loses your place.",
                  },
                ]}
              />
            </>
          }
          visual={<ContinueReadingShowcase />}
        />
      </Band>

      <Band id="notes" tone="plain">
        <StackedSection
          intro={
            <SectionIntro label="Highlights and notes" title="Study, not just read.">
              Select text to highlight it in one of four colours or add a note. Bookmarks, notes and
              highlights sit together in the Annotations panel, and one tap opens the page. Five
              past highlights come back on Home each day, and you can export them all.
            </SectionIntro>
          }
          visual={<NotesHighlightsShowcase />}
        />
      </Band>

      <Band id="devices" tone="blue">
        <SplitSection
          intro={
            <SectionIntro label="Across devices" title="One library, every screen.">
              Read on your laptop, then open the same PDF on your phone at the same page. Readshelf
              works in the browser on computers, tablets and phones.
            </SectionIntro>
          }
          visual={<CrossDeviceShowcase />}
        />
      </Band>

      <Band id="questions" tone="plain">
        <Faq items={FAQ} />
      </Band>

      <ClosingCta
        title="Bring your PDFs."
        body="Upload a file and start reading. Your page, highlights and notes will be waiting on every device."
      />
    </MarketingPage>
  );
}
