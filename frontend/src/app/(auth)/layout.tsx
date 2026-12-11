import { Check } from "lucide-react";
import { Brand } from "@/components/brand";
import { StoreProvider } from "@/store/store-provider";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <StoreProvider><div className="min-h-dvh lg:grid lg:grid-cols-2">
      <aside className="hidden flex-col justify-between border-r bg-sidebar p-12 lg:flex xl:p-16">
        <Brand />
        <div className="max-w-md py-16">
          <p className="mb-6 font-mono text-xs uppercase tracking-widest text-muted-foreground">A calmer way to build</p>
          <h2 className="text-4xl font-semibold leading-tight tracking-tight">Your next release<br />starts with focus.</h2>
          <p className="mt-6 text-base leading-7 text-muted-foreground">A developer-first workspace, built incrementally with real persistence and secure authentication.</p>
          <ul className="mt-8 space-y-4 text-sm">
            {["Secure, cookie-based sessions", "A focused, responsive workspace", "Clear milestones. No fake functionality."].map((text) => <li key={text} className="flex items-center gap-3"><Check aria-hidden="true" className="size-4 text-muted-foreground" />{text}</li>)}
          </ul>
        </div>
        <p className="text-xs text-muted-foreground">DevFlow / Built with clarity. Shipped incrementally.</p>
      </aside>
      <main className="flex min-h-dvh flex-col px-6 py-8 sm:px-12">
        <div className="lg:hidden"><Brand /></div>
        <div className="mx-auto my-auto w-full max-w-sm py-12">{children}</div>
        <p className="text-center text-xs leading-5 text-muted-foreground">Projects, tasks, Kanban, and team collaboration are available.</p>
      </main>
    </div></StoreProvider>
  );
}
