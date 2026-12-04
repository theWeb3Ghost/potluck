import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/venues", label: "Venues" },
  { href: "/admin/games", label: "Games" },
  { href: "/admin/payouts", label: "Payouts" },
  { href: "/admin/audit", label: "Audit log" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/sign-in");

  // Role is verified against the database here (not just the JWT)
  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!user || user.role !== "ADMIN" || user.status !== "ACTIVE") {
    redirect("/");
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">
          Admin <span className="text-[var(--gold)]">control room</span>
        </h1>
        <span className="badge badge-gold">{user.email}</span>
      </div>
      <nav className="mt-6 flex gap-2 flex-wrap">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className="btn btn-ghost !py-2 !px-4 !text-xs">
            {n.label}
          </Link>
        ))}
      </nav>
      <div className="mt-8">{children}</div>
    </div>
  );
}
