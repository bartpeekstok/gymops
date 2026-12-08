import type { Metadata } from "next";
import { WebinarCijfersPage } from "@/components/site";

// Invulpagina voor deelnemers van het webinar. Geen landingspagina, dus niet in de zoekresultaten.
export const metadata: Metadata = {
  title: "Vul je zeven cijfers in | GymOps webinar",
  description:
    "Invulpagina bij het webinar Twee banen, één salaris op donderdag 10 december 2026 om 12:30 uur. Vul de zeven cijfers van je gym in en zie direct je uurloon, je omzet per les en wat het kost om jou te vervangen.",
  robots: { index: false, follow: true },
};

export default function Page() { return <WebinarCijfersPage />; }
