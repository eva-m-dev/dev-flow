const roadmap = [
  ["—", "Production rollout", "Validate the deployed infrastructure and operational controls."],
] as const;

export default function Home() {
  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-8 sm:px-10">
      <header className="flex items-center justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800">
        <Link href="/" aria-label="DevFlow home" className="flex items-center gap-3 font-semibold tracking-tight">
          <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-900 font-mono text-sm text-white dark:bg-zinc-100 dark:text-zinc-900">
            df
          </span>
          DevFlow
        </Link>
        <Link href="/login" className="text-sm font-medium underline-offset-4 hover:underline">Sign in</Link>
      </header>

      <main className="py-16 sm:py-24">
        <p className="mb-5 font-mono text-xs uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
          Developer project management
        </p>
        <h1 className="max-w-2xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          A focused workspace.<br />Built for your next release.
        </h1>
        <p className="mt-6 max-w-xl text-base leading-7 text-zinc-600 dark:text-zinc-400">
          DevFlow brings projects, tasks, and team collaboration together.
          We are building it incrementally, with a real PostgreSQL database
          and clearly defined milestones.
        </p>

        <section aria-labelledby="foundation-heading" className="mt-12 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="foundation-heading" className="text-lg font-semibold">07 / Production hardening</h2>
            <span className="rounded-md bg-zinc-100 px-2.5 py-1 text-xs font-medium dark:bg-zinc-800">
              Current milestone
            </span>
          </div>
          <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            Next.js, Express, TypeScript, Tailwind CSS, Prisma, and Docker.
            Secure authentication, responsive navigation, and persistent
            project and task workflows are now available.
            Board drag-and-drop persists optimistically with rollback on failure.
            Project invitations, member roles, notifications, comments, and activity history are available.
            The dashboard and appearance preferences use real account and project data.
            Account settings include profile and password management.
            Automated checks and deployment safeguards support the next release.
          </p>
          <Link href="/register" className="mt-5 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80">Create your account</Link>
        </section>

        <section aria-labelledby="roadmap-heading" className="mt-12">
          <h2 id="roadmap-heading" className="text-sm font-semibold">What comes next</h2>
          <ol className="mt-4 grid gap-4 sm:grid-cols-2">
            {roadmap.map(([phase, title, description]) => (
              <li key={title} className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
                <div className="flex items-start justify-between gap-4">
                  <h3 className="text-sm font-medium">
                    <span className="mr-2 font-mono text-zinc-500">{phase}</span>
                    {title}
                  </h3>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">Pending</span>
                </div>
                <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{description}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t border-zinc-200 py-6 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        DevFlow / Built with clarity. Shipped incrementally.
      </footer>
    </div>
  );
}
import Link from "next/link";

