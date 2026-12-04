import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { SignUpClient } from "@/components/sign-up-client";

export default async function SignUpPage() {
  const session = await auth();
  if (session?.user?.id) redirect("/dashboard");
  return <SignUpClient />;
}
