import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { SignInClient } from "@/components/sign-in-client";

export default async function SignInPage() {
  const session = await auth();
  if (session?.user?.id) redirect("/dashboard");

  const configured = ["github", "discord", "twitter"].filter((p) => {
    if (p === "github") return Boolean(process.env.GITHUB_CLIENT_ID);
    if (p === "discord") return Boolean(process.env.DISCORD_CLIENT_ID);
    if (p === "twitter") return Boolean(process.env.TWITTER_CLIENT_ID);
    return false;
  });

  return <SignInClient configured={configured} />;
}
