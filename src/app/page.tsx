import { CertificatePanel } from "@/components/certificate-panel";
import { CsrPanel } from "@/components/csr-panel";
import { KeyPanel } from "@/components/key-panel";
import { UtilitiesPanel } from "@/components/utilities-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const TABS = [
  { value: "keys", label: "Keys", panel: <KeyPanel /> },
  { value: "certificate", label: "Certificate", panel: <CertificatePanel /> },
  { value: "csr", label: "CSR", panel: <CsrPanel /> },
  { value: "utilities", label: "Utilities", panel: <UtilitiesPanel /> },
];

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
      <header className="mb-8 space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Certificate Generator
        </h1>
        <p className="text-muted-foreground text-sm">
          Keys, self-signed certificates, signing requests and digests — the
          everyday OpenSSL jobs, in a form.
        </p>
      </header>

      <Tabs defaultValue="keys" className="space-y-6">
        <TabsList>
          {TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {TABS.map((tab) => (
          <TabsContent key={tab.value} value={tab.value}>
            {tab.panel}
          </TabsContent>
        ))}
      </Tabs>
    </main>
  );
}
