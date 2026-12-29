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

const TITLE = "Online EPUB reader";
const PATH = "/epub-reader";
const DESCRIPTION =
  "Read your EPUB books online in the browser, on a computer, tablet or phone. Readshelf keeps your place, highlights and notes in sync, with fonts, themes and layouts you can adjust.";

const FAQ: ReadonlyArray<FaqItem> = [
  {
    question: "Which EPUB files can I read?",
    answer:
      "EPUB files without DRM, up to 50 MB each and 250 MB in total. Books bought with copy protection, as many store books are, can't be opened. Readshelf tells you when that happens.",
  },
  {
    question: "Do I need to install anything?",
    answer:
      "No. Readshelf runs in a modern browser on Windows, macOS, Linux, Android and iOS. You can also install it from the browser so it opens like an app.",
  },
  {
    question: "Does it keep my place on my phone and my laptop?",
    answer:
      "Yes. Your place, highlights, notes and bookmarks follow your account. If another device is further ahead, Readshelf asks before it jumps there.",
  },
  {
    question: "Can I read without an internet connection?",
    answer:
      "Not yet. Opening a book and saving your place need a connection. You can log reading you did elsewhere afterwards.",
  },
  {
    question: "Who can see my books?",
    answer:
      "Only you. Uploaded files are private to your account. A public shelf is off by default, and even when it's on, visitors see only the titles and progress you choose.",
  },
  {
    question: "Can I get my highlights out?",
    answer:
      "Yes. Export highlights and notes as Markdown, for Obsidian or Notion, or as CSV. Copy them or download a file, for one book or all of them.",
  },
];

export const metadata = buildPageMetadata({ title: TITLE, path: PATH, description: DESCRIPTION });

export default function EpubReaderPage() {
  return (
    <MarketingPage
      jsonLd={pageJsonLd({ name: TITLE, path: PATH, description: DESCRIPTION, faq: FAQ })}
    >
      <MarketingHero
        eyebrow="EPUB reader"
        title={
          <>
            Read EPUB books online,{" "}
            <span className="font-serif font-normal tracking-[-0.025em] italic">
              in your browser.
            </span>
          </>
        }
        lede="Upload your EPUB files and read them on any device. Readshelf keeps your chapter and your place, so you pick up exactly where you stopped."
        facts={["No app to install", "Your place on every device", "Private by default"]}
        secondary={{ href: "/features", label: "All features" }}
        visual={<HeroReadingStage />}
      />

      <Band id="reading" tone="grey">
        <SplitSection
          intro={
            <>
              <SectionIntro label="Reading" title="Set the page the way you like to read.">
                Text reflows to fit your screen. Change it while you read and your place stays put.
              </SectionIntro>
              <FeatureList
                items={[
                  {
                    title: "Scroll or pages",
                    body: "Scroll through a chapter, or turn pages with the buttons, a swipe or the arrow keys. One or two pages side by side on a wide screen.",
                  },
                  {
                    title: "Text and paper",
                    body: "Font size, line spacing, margins, and paper, sepia or night pages.",
                  },
                  {
                    title: "Easier fonts",
                    body: "Easy read (Atkinson Hyperlegible) and Dyslexia friendly (OpenDyslexic), beside the book's own font.",
                  },
                  {
                    title: "Chapters and search",
                    body: "Open Contents for the chapter list, or search the whole book and jump to a result.",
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
            <SectionIntro label="Highlights and notes" title="Mark the lines that matter.">
              Select text to highlight it in one of four colours or add a note. Bookmarks, notes and
              highlights sit together in the Annotations panel, and one tap opens the passage. Five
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
              Read a chapter on your laptop, then open the same book on your phone at the same
              place. Readshelf works in the browser on computers, tablets and phones.
            </SectionIntro>
          }
          visual={<CrossDeviceShowcase />}
        />
      </Band>

      <Band id="questions" tone="plain">
        <Faq items={FAQ} />
      </Band>

      <ClosingCta
        title="Bring your EPUBs."
        body="Upload a book and start reading. Your place, highlights and notes will be waiting on every device."
      />
    </MarketingPage>
  );
}
