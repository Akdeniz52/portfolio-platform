import type { Metadata } from "next";
import { ConnectivityCheck } from "@/components/connectivity-check";
export const metadata: Metadata = {
  title: "Local connectivity diagnostics",
  robots: { index: false, follow: false },
};
export default function Diagnostics() {
  return (
    <main className="container section">
      <h1>Project foundation</h1>
      <p>Local development connectivity diagnostics.</p>
      <ConnectivityCheck />
    </main>
  );
}
