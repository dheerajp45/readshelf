import {
  AnalyticsPreviewShowcase,
  ContinueReadingShowcase,
  CrossDeviceShowcase,
  HeroReadingStage,
  NotesHighlightsShowcase,
  PrivateShelfShowcase,
} from "@/components/landing/landing-showcase";
import {
  Band,
  ClosingCta,
  FeatureList,
  MarketingHero,
  MarketingPage,
  SectionIntro,
  SplitSection,
  StackedSection,
} from "@/components/marketing/marketing-page";
import { buildPageMetadata, pageJsonLd } from "@/lib/site";

const TITLE = "Features";
const DESCRIPTION =
  "Everything Readshelf does: read your own PDF and EPUB books in the browser, keep your place on every device, highlight, take notes, review and export them, and track your reading.";

export const metadata = buildPageMetadata({
  title: TITLE,
  path: "/features",
  description: DESCRIPTION,
});

export default function FeaturesPage() {
  return (
    <MarketingPage
      jsonLd={pageJsonLd({ name: TITLE, path: "/features", description: DESCRIPTION })}
    >
      <MarketingHero
        eyebrow="Features"
        title={
          <>
            A reading room for{" "}
            <span className="font-serif font-normal tracking-[-0.025em] italic">
              the books you own.
            </span>
          </>
        }
        lede="Upload your PDFs and EPUBs once. Read them in the browser on any device, with your place, highlights and notes kept together."
        facts={["PDF and EPUB", "Works in the browser", "Private by default"]}
        secondary={{ href: "/epub-reader", label: "How reading works" }}
        visual={<HeroReadingStage />}
      />

      <Band id="reading" tone="grey">
        <SplitSection
          intro={
            <>
              <SectionIntro label="Reading" title="Your place, kept for you.">
                Readshelf saves where you are as you read, and the furthest point you have reached.
                Jump ahead to check something and you can always get back.
              </SectionIntro>
              <FeatureList
                items={[
                  {
                    title: "Saved as you read",
                    body: "Your page or chapter saves on its own a few seconds after you stop. Save progress keeps it straight away.",
                  },
                  {
                    title: "Back to page N",
                    body: "After a jump from Contents, search or a highlight, one button takes you back. Auto-save waits while it shows, and starts again if you read on.",
                  },
                  {
                    title: "Read and Skim",
                    body: "Skim to look around a book without moving the furthest point you have read.",
                  },
                  {
                    title: "Comfortable text",
                    body: "Paper, sepia and night pages, font size, line spacing and margins, plus Easy read and Dyslexia friendly fonts.",
                  },
                  {
                    title: "Made for phones too",
                    body: "Pinch to zoom, one tools sheet within thumb reach, and scroll or page-turn layouts.",
                  },
                  {
                    title: "Keyboard shortcuts",
                    body: "H highlight, N note, B bookmark, / search. Press ? in the reader to see them all.",
                  },
                ]}
              />
            </>
          }
          visual={<ContinueReadingShowcase />}
        />
      </Band>

      <Band id="highlights" tone="plain">
        <StackedSection
          intro={
            <SectionIntro label="Highlights and notes" title="Keep what you underline.">
              Highlight a passage in one of four colours, add a note or a bookmark. Then come back
              to them, not just once.
            </SectionIntro>
          }
          aside={
            <FeatureList
              items={[
                {
                  title: "Today's highlights",
                  body: "Five of your past highlights on Home each day. Keep, favourite or discard each one, or open it in the book.",
                },
                {
                  title: "One Highlights page",
                  body: "Every highlight and note from every book. Search them, or filter by colour, book or favourites.",
                },
                {
                  title: "Export",
                  body: "Copy or download as Markdown for Obsidian or Notion, or as CSV for a spreadsheet.",
                },
              ]}
            />
          }
          visual={<NotesHighlightsShowcase />}
        />
      </Band>

      <Band id="devices" tone="blue">
        <SplitSection
          intro={
            <SectionIntro
              label="Across devices"
              title="Start on your laptop, carry on from your phone."
            >
              Your place, highlights and notes follow your account. When another device is further
              ahead, Readshelf asks before it jumps. You can install it from the browser like an
              app. Reading needs an internet connection.
            </SectionIntro>
          }
          visual={<CrossDeviceShowcase />}
        />
      </Band>

      <Band id="activity" tone="grey">
        <StackedSection
          intro={
            <SectionIntro label="Activity" title="See how your reading adds up.">
              Reading time from all your devices in one place, counted in your own timezone.
            </SectionIntro>
          }
          aside={
            <FeatureList
              items={[
                {
                  title: "Analytics",
                  body: "The last 365 days, your streaks and the saved progress in each book.",
                },
                {
                  title: "Paper books too",
                  body: "Log reading you did away from the screen, so the totals stay true.",
                },
                {
                  title: "A yearly goal",
                  body: "Set a number of books or hours. On track counts from the day you set it.",
                },
              ]}
            />
          }
          visual={<AnalyticsPreviewShowcase />}
        />
      </Band>

      <Band id="private" tone="plain">
        <SplitSection
          intro={
            <>
              <SectionIntro
                label="Private library"
                title="Private by default. Public only when you choose."
              >
                Files you upload open only from your account. Nobody else can browse or download
                them.
              </SectionIntro>
              <FeatureList
                items={[
                  {
                    title: "A public shelf",
                    body: "Off until you turn it on, then you pick each book. Visitors see titles and progress, never highlights or notes.",
                  },
                  {
                    title: "Webhooks",
                    body: "Send your reading events to your own HTTPS address.",
                  },
                  {
                    title: "Limits",
                    body: "Up to 50 MB a file and 250 MB in total. DRM-protected EPUBs and password-protected PDFs can't be opened.",
                  },
                ]}
              />
            </>
          }
          visual={<PrivateShelfShowcase />}
        />
      </Band>

      <ClosingCta
        title={
          <>
            Ready for your{" "}
            <span className="font-serif font-normal tracking-[-0.02em] whitespace-nowrap italic">
              next chapter?
            </span>
          </>
        }
        body="Bring your own PDFs and EPUBs. Your place, highlights and notes will be waiting in your library."
      />
    </MarketingPage>
  );
}
