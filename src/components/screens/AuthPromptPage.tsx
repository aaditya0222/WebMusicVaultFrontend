import { Button } from "@/components/ui/button";
import { LinkPending } from "@/components/ui/link-pending";
import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import AuthNavbar from "../Navbar/AuthNavbar";
import { toastList } from "@/utils/toastList";
import { useRouter } from "next/navigation";
interface AuthPromptPageProps {
  feature?: string;
  showHeader?: boolean;
}

const AuthPromptPage = ({
  feature = "This page",
  showHeader = true,
}: AuthPromptPageProps) => {
  const router = useRouter();

  return (
    <>
      {showHeader && <AuthNavbar />}
      <div className="flex min-h-svh w-full items-center justify-center px-5 py-10">
        <div className="w-full max-w-md flex flex-col items-center gap-5 text-center">
          <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center shrink-0">
            <LockKeyhole className="w-7 h-7 text-muted-foreground" />
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-lg sm:text-xl font-semibold text-foreground leading-snug">
              Whoa, not so fast 👀
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              <span className="font-medium text-foreground break-words">
                {feature}
              </span>{" "}
              is for members only. The good news? Joining is free and takes
              about 30 seconds — less time than finding a song you actually
              like.
            </p>
          </div>

          <div className="w-full rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground leading-relaxed text-left">
            <p>
              ✅ Already have an account? Just sign in and you&apos;re good to
              go.
            </p>
            <p className="mt-1">
              🎵 New here? Create an account — we don&apos;t bite.
            </p>
          </div>

          <div className="flex flex-col gap-3 w-full">
            <Button asChild className="w-full gap-2">
              <Link href="/signup">
                I&apos;m new — let&apos;s go
                <LinkPending label="Opening sign up" />
              </Link>
            </Button>
            <Button asChild variant="secondary" className="w-full gap-2">
              <Link href="/login">
                I have an account
                <LinkPending label="Opening sign in" />
              </Link>
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                router.replace("/");
                toastList.guestMode();
              }}
            >
              Continue as a guest
            </Button>
          </div>
        </div>
      </div>
    </>
  );
};

export default AuthPromptPage;
