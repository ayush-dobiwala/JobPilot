import { FREE_TIER_MATCH_SCORES_PER_MONTH, PRO_MONTHLY_PRICE_USD } from "@jobpilot/shared-types";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { DemoBoard } from "@/app/landing/DemoBoard";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Button } from "@/components/ui/button";
import { warmApi } from "@/lib/api";

const features = [
  {
    title: "One card for each job",
    body: "Each card holds the company, the role, a link to the posting and your notes. The board has five columns: Wishlist, Applied, Interview, Offer and Rejected. Drag a card when something changes, or open it to edit or delete it.",
  },
  {
    title: "Check your resume against a posting",
    body: `Paste a job description and your resume. You get a match score, the keywords the posting uses that your resume is missing, and suggestions for what to change. Free accounts get ${FREE_TIER_MATCH_SCORES_PER_MONTH} checks a month.`,
  },
] as const;

export function LandingPage() {
  useEffect(() => {
    warmApi();
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <Link to="/" className="font-display text-2xl font-bold tracking-tight">
          JobPilot
        </Link>
        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Main">
          <Link
            to="/about"
            className="hidden rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground sm:inline-block"
          >
            About
          </Link>
          <ThemeToggle />
          <Button asChild variant="ghost">
            <Link to="/sign-in">Sign in</Link>
          </Button>
          <Button asChild className="hidden sm:inline-flex">
            <Link to="/sign-up">Create free account</Link>
          </Button>
        </nav>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid max-w-6xl gap-x-16 gap-y-6 px-5 pb-10 pt-6 sm:px-8 sm:pt-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-end lg:pb-14">
          <h1 className="max-w-[15ch] text-[2.5rem] font-bold leading-[1.04] tracking-tight sm:text-6xl lg:text-[4.25rem]">
            Track every job application on one board.
          </h1>
          <div className="lg:pb-2">
            <p className="max-w-[34rem] text-lg leading-relaxed text-muted-foreground">
              Add each job you apply for and drag it from Wishlist to Offer as you hear back. Paste
              a job posting to see how well your resume matches it.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Button asChild size="lg">
                <Link to="/sign-up">Create free account</Link>
              </Button>
              <Link
                to="/sign-in"
                className="rounded-sm text-sm font-semibold underline-offset-4 hover:underline"
              >
                I already have an account
              </Link>
            </div>
          </div>
        </section>

        <section aria-labelledby="demo-heading" className="bg-sky text-sky-foreground">
          <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
            <h2 id="demo-heading" className="text-xl font-semibold">
              Try it: drag a card to another column
            </h2>
            <p className="mt-1 max-w-prose text-sm text-sky-foreground/75">
              This example board isn’t saved. With a keyboard, press Tab to reach a card and the
              left or right arrow key to move it.
            </p>
            <div className="mt-7">
              <DemoBoard />
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
          <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
            {features.map((feature) => (
              <div key={feature.title} className="max-w-[34rem]">
                <h2 className="text-3xl font-semibold leading-tight tracking-tight">
                  {feature.title}
                </h2>
                <p className="mt-4 text-base leading-relaxed text-muted-foreground">
                  {feature.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section
          id="pricing"
          aria-labelledby="pricing-heading"
          className="mx-auto max-w-6xl px-5 pb-20 sm:px-8 sm:pb-28"
        >
          <h2 id="pricing-heading" className="text-3xl font-semibold tracking-tight">
            Pricing
          </h2>
          <dl className="mt-8 grid max-w-3xl gap-10 sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-border">
            <div className="sm:pr-10">
              <dt className="font-display text-lg font-semibold">Free</dt>
              <dd className="mt-1">
                <p className="font-display text-5xl font-bold tracking-tight">$0</p>
                <p className="mt-3 text-muted-foreground">
                  The board, plus {FREE_TIER_MATCH_SCORES_PER_MONTH} resume match checks a month.
                </p>
              </dd>
            </div>
            <div className="sm:pl-10">
              <dt className="font-display text-lg font-semibold">Pro</dt>
              <dd className="mt-1">
                <p className="font-display text-5xl font-bold tracking-tight">
                  ${PRO_MONTHLY_PRICE_USD}
                  <span className="ml-1 font-sans text-base font-normal text-muted-foreground">
                    a month
                  </span>
                </p>
                <p className="mt-3 text-muted-foreground">
                  Everything in Free, with unlimited match checks. Upgrade any time from Billing.
                </p>
              </dd>
            </div>
          </dl>
          <Button asChild size="lg" className="mt-10">
            <Link to="/sign-up">Create free account</Link>
          </Button>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
