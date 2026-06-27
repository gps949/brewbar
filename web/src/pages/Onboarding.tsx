import { useState } from "react";
import { Copy, Check, ExternalLink } from "lucide-react";
import { Card, CardContent } from "@/components/ui/primitives.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useT } from "@/i18n/index.ts";

const INSTALL_CMD =
  '/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"';

export function Onboarding() {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <Card className="w-full max-w-xl">
        <CardContent className="space-y-5 p-8 text-center">
          <div className="text-5xl">🍺</div>
          <div>
            <h1 className="text-2xl font-semibold">{t("onboarding.welcome")}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("onboarding.notFound")}
            </p>
          </div>
          <div className="group relative text-left">
            <pre className="overflow-x-auto rounded-md bg-muted p-3 pr-10 font-mono text-xs">
              <code>{INSTALL_CMD}</code>
            </pre>
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1"
              onClick={() => {
                void navigator.clipboard.writeText(INSTALL_CMD);
                setCopied(true);
              }}
            >
              {copied ? <Check className="text-success" /> : <Copy />}
            </Button>
          </div>
          <div className="flex justify-center gap-2">
            <Button variant="outline" onClick={() => location.reload()}>
              {t("onboarding.reload")}
            </Button>
            <a href="https://brew.sh" target="_blank" rel="noreferrer">
              <Button variant="ghost">
                brew.sh <ExternalLink className="size-4" />
              </Button>
            </a>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
