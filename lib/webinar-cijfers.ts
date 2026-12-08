/* Rekenhulp bij het webinar "Twee banen, één salaris" (/webinar/cijfers).

   De zeven cijfers, hun volgorde en hun eenheden komen uit de uitleg-pdf
   (public/downloads/gymops-webinar-zeven-cijfers.pdf). Cijfer 2 heeft twee
   invulvakken, net als op het invulblad: "noteer ze los van elkaar".

   De drie kerncijfers volgen de omschrijvingen op /webinar (WB.getallen in
   components/site.jsx). Deze module rekent alleen: niets wordt bewaard of
   verstuurd. */

export type CijferKey =
  | "salaris"
  | "urenLessen"
  | "urenEromheen"
  | "omzet"
  | "lessen"
  | "coachPerLes"
  | "perLid"
  | "aanvragen"
  | "winst";

export type Cijfers = Record<CijferKey, number>;
export type Invoer = Record<CijferKey, string>;

export type CijferVeld = {
  key: CijferKey;
  /** Nummer van het cijfer in de pdf. Cijfer 2 komt twee keer voor. */
  nr: number;
  /** Titel boven het invulvak. */
  label: string;
  /** Korte naam, voor "Vul nog in: ...". */
  kort: string;
  /** Uitleg uit de pdf, ingekort. */
  uitleg: string;
  /** Bedrag in euro's: toont het euroteken voor het invulvak. */
  euro: boolean;
  /** Eenheid achter het invulvak, zoals op het invulblad. */
  eenheid: string;
};

export const CIJFER_VELDEN: CijferVeld[] = [
  {
    key: "salaris", nr: 1, label: "Wat je jezelf per maand betaalt", kort: "wat je jezelf betaalt",
    uitleg: "Alles wat vanuit de gym naar jou persoonlijk gaat.",
    euro: true, eenheid: "per maand",
  },
  {
    key: "urenLessen", nr: 2, label: "Uren lessen geven", kort: "uren lessen geven",
    uitleg: "De uren dat je zelf les geeft. Uren per week × 4,33.",
    euro: false, eenheid: "uur per maand",
  },
  {
    key: "urenEromheen", nr: 2, label: "Uren werk eromheen", kort: "uren werk eromheen",
    uitleg: "Het rooster, de appjes, de administratie en het schoonmaken. Uren per week × 4,33.",
    euro: false, eenheid: "uur per maand",
  },
  {
    key: "omzet", nr: 3, label: "Je omzet per maand, exclusief btw", kort: "omzet",
    uitleg: "Alle omzet van de gym: abonnementen, rittenkaarten, personal training en losse verkoop.",
    euro: true, eenheid: "per maand",
  },
  {
    key: "lessen", nr: 4, label: "Het aantal lessen per maand", kort: "aantal lessen",
    uitleg: "Alle groepslessen op je rooster, van alle coaches samen. Lessen per week × 4,33.",
    euro: false, eenheid: "per maand",
  },
  {
    key: "coachPerLes", nr: 5, label: "Wat een coach je per les kost", kort: "kosten coach per les",
    uitleg: "Wat jij betaalt als een ander één les geeft. Zzp'er: het bedrag per les van de factuur. Loondienst: de loonkosten per maand, inclusief werkgeverslasten, gedeeld door het aantal lessen.",
    euro: true, eenheid: "per les",
  },
  {
    key: "perLid", nr: 6, label: "Wat een lid gemiddeld per maand betaalt", kort: "gemiddeld per lid",
    uitleg: "Het gemiddelde over al je betalende leden, niet de prijs op je website. Omzet uit abonnementen gedeeld door het aantal leden.",
    euro: true, eenheid: "per maand",
  },
  {
    key: "aanvragen", nr: 7, label: "Hoeveel aanvragen je per maand krijgt", kort: "aanvragen",
    uitleg: "Iedereen die interesse toonde: proeflessen, intakes, formulieren, appjes en telefoontjes.",
    euro: false, eenheid: "per maand",
  },
  /* Geen van de zeven cijfers uit de pdf (nr 0): alleen nodig voor het extra
     blok over de waarde van de gym. */
  {
    key: "winst", nr: 0, label: "Je winst per maand, vóór je eigen loon", kort: "winst",
    uitleg: "De winst van de gym voordat je jezelf iets betaalt: vóór je loon, managementfee of privé-opnames. Neem je jaarwinst en deel door twaalf.",
    euro: true, eenheid: "per maand",
  },
];

/* Voorbeeldcijfers. Salaris, uren, lessen en het bedrag per lid zijn de
   rekenvoorbeelden uit de pdf. Omzet, coachkosten en aanvragen staan niet in
   de pdf en zijn gekozen voor een kleine CrossFit-gym in Nederland met 120
   leden: € 14.400 aan abonnementen (pdf) plus personal training en losse
   verkoop. */
export const VOORBEELD: Cijfers = {
  salaris: 2400,
  urenLessen: 69,
  urenEromheen: 104,
  omzet: 16500,
  lessen: 165,
  coachPerLes: 30,
  perLid: 120,
  aanvragen: 12,
  winst: 6000,
};

/* Van week naar maand, zoals in de pdf: keer 4,33, afgerond op hele uren.
   16 en 24 uur per week geven zo 69 en 104 uur per maand, samen 173. Niet
   afronden zou 173,2 uur geven en het uurloon een cent laten verschillen van
   de pdf en de slides. */
export const WEKEN_PER_MAAND = 4.33;
export function naarMaand(perWeek: number): number {
  return Math.round(perWeek * WEKEN_PER_MAAND);
}

/* De twee urenvakken (cijfer 2) vul je per week of per maand in. Per week is
   de standaard; per maand is er voor wie het invulblad uit de pdf al invulde. */
export type UrenPer = "week" | "maand";

/* Voorbeeld per week bij de urenvakken: de 16 en 24 uur uit de pdf. */
export const VOORBEELD_WEEK = { urenLessen: 16, urenEromheen: 24 } as const;

/* Zijn de twee urenvakken samen meer dan dit aantal uren per week, dan zijn
   het bijna zeker maandgetallen. Dan tonen we een waarschuwing. De grens
   geldt voor de som: de 69 lesuren per maand uit de pdf blijven alleen onder
   elke grens per vak, maar zouden ongemerkt 299 uur per maand worden. */
export const MAX_UREN_PER_WEEK = 80;

/* Voorbeelden die alle vakken in één keer invullen. Het eerste is het
   rekenvoorbeeld van hierboven. Het tweede is een samengesteld voorbeeld van
   een patroon dat we vaak zien: de eigenaar geeft bijna alle lessen zelf en
   betaalt zichzelf weinig. Het zijn geen cijfers van één echte gym. */
export type Voorbeeld = {
  id: string;
  naam: string;
  omschrijving: string;
  urenPer: UrenPer;
  invoer: Invoer;
};

export const VOORBEELDEN: Voorbeeld[] = [
  {
    id: "pdf",
    naam: "Kleine gym met 120 leden",
    omschrijving: "Het rekenvoorbeeld uit de PDF.",
    urenPer: "week",
    invoer: {
      salaris: "2400", urenLessen: "16", urenEromheen: "24", omzet: "16500",
      lessen: "165", coachPerLes: "30", perLid: "120", aanvragen: "12", winst: "6000",
    },
  },
  {
    id: "zelf",
    naam: "Eigenaar geeft bijna alle lessen zelf",
    omschrijving: "Veel uren op het rooster, weinig salaris.",
    urenPer: "week",
    invoer: {
      salaris: "2500", urenLessen: "28", urenEromheen: "24", omzet: "22000",
      lessen: "150", coachPerLes: "30", perLid: "62", aanvragen: "10", winst: "9000",
    },
  },
];

export const LEGE_INVOER: Invoer = {
  salaris: "", urenLessen: "", urenEromheen: "", omzet: "",
  lessen: "", coachPerLes: "", perLid: "", aanvragen: "", winst: "",
};

/* Leest een getal zoals Nederlanders het typen: punt voor duizendtallen,
   komma voor decimalen. "2400", "2.400" en "2.400,00" zijn alle drie 2400;
   "17,5" en "17.5" zijn 17,5. Leeg geeft null, onleesbaar geeft NaN. */
export function leesGetal(tekst: string): number | null {
  const s = String(tekst ?? "").replace(/[\s€]/g, "");
  if (s === "") return null;
  let norm: string;
  if (s.includes(",")) {
    // Met komma: punten zijn duizendtallen, de komma is de decimaal.
    if (!/^(\d{1,3}(\.\d{3})+|\d+),\d*$/.test(s)) return NaN;
    norm = s.replace(/\./g, "").replace(",", ".");
  } else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) {
    // "2.400" of "1.250.000": punten zijn duizendtallen.
    norm = s.replace(/\./g, "");
  } else {
    // "17.5": een enkele punt als decimaal. Ook "17." tijdens het typen.
    if (!/^\d+\.?\d*$/.test(s)) return NaN;
    norm = s;
  }
  const n = Number(norm);
  return Number.isFinite(n) ? n : NaN;
}

/* Getal in Nederlandse notatie: 2.400 of 13,87. Zelf opgebouwd in plaats van
   via Intl, zodat server en browser altijd dezelfde tekst geven. */
export function getal(n: number, decimalen = 0): string {
  const [heel, dec] = Math.abs(n).toFixed(decimalen).split(".");
  const metPunten = heel.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const nul = Number(heel) === 0 && (!dec || Number(dec) === 0);
  return (n < 0 && !nul ? "-" : "") + metPunten + (dec ? "," + dec : "");
}

/* Een ingevuld cijfer terug laten zien: hele getallen zonder decimalen,
   anders met twee ("27,50") of, voor uren en aantallen, met één ("17,5"). */
export function invoerGetal(n: number, isEuro: boolean): string {
  const honderdsten = Math.round(n * 100);
  if (honderdsten % 100 === 0) return getal(n);
  return getal(n, isEuro || honderdsten % 10 !== 0 ? 2 : 1);
}

/* Vaste spatie tussen het euroteken en het bedrag, zodat het niet afbreekt. */
const VASTE_SPATIE = String.fromCharCode(160);

/* Bedrag met euroteken: "€ 2.400" of, met decimalen, "€ 13,87".
   Heet bedrag en niet euro: components/site.jsx heeft al een eigen euro(). */
export function bedrag(n: number, decimalen = 0): string {
  return "€" + VASTE_SPATIE + getal(n, decimalen);
}

/* Een ingevuld bedrag terug laten zien: "€ 2.400" of "€ 27,50". */
export function invoerBedrag(n: number): string {
  return "€" + VASTE_SPATIE + invoerGetal(n, true);
}

/* ---- De drie kerncijfers ---- */

/* 1. Jouw uurloon: wat je jezelf per maand betaalt, gedeeld door al je uren
      (lessen geven plus het werk eromheen). */
export function uurloon(c: Pick<Cijfers, "salaris" | "urenLessen" | "urenEromheen">) {
  const uren = c.urenLessen + c.urenEromheen;
  return { uren, perUur: uren > 0 ? c.salaris / uren : null };
}

/* 2. Omzet per les: je omzet per maand gedeeld door het aantal lessen. */
export function omzetPerLes(c: Pick<Cijfers, "omzet" | "lessen">) {
  return { perLes: c.lessen > 0 ? c.omzet / c.lessen : null };
}

/* 3. Jou vervangen: wat het kost als een ander jouw lessen en het werk
      eromheen overneemt. De pdf geeft alleen een bedrag per les (cijfer 5),
      geen uurtarief voor het werk eromheen. Daarom de simpelste som met de
      zeven cijfers: een les telt als één uur, en het werk eromheen rekenen we
      tegen hetzelfde bedrag. De twee delen blijven los zichtbaar. */
export function jouVervangen(c: Pick<Cijfers, "urenLessen" | "urenEromheen" | "coachPerLes">) {
  const lessen = c.urenLessen * c.coachPerLes;
  const eromheen = c.urenEromheen * c.coachPerLes;
  return { lessen, eromheen, totaal: lessen + eromheen };
}

/* 3b. Jou vervangen door iemand in loondienst. De som hierboven is het
       gunstigste geval: zzp'ers, je betaalt alleen de uren zelf. In loondienst
       betaal je een contract, met voorbereiding, openen, sluiten en overleg
       erbij. Richtbedragen: een coach met een contract van 40 uur geeft
       ongeveer 28 lesuren per week en kost ongeveer € 4.500 per maand aan
       loonkosten (bandbreedte € 4.000 tot € 5.000). Voor het werk eromheen
       is 24 uur werk een contract van 30 uur; bij € 3.500 bruto voltijd is
       dat ongeveer € 3.500 per maand inclusief werkgeverslasten. Het is een
       schatting, daarom afgerond op tientallen. */
export const LOONDIENST = {
  lesurenPerWeek: 28,
  contractLessen: 40,
  kostenLessen: 4500,
  urenEromheenPerWeek: 24,
  contractEromheen: 30,
  kostenEromheen: 3500,
} as const;

const opTien = (n: number) => Math.round(n / 10) * 10;

export function jouVervangenLoondienst(c: Pick<Cijfers, "urenLessen" | "urenEromheen">) {
  const deelLessen = c.urenLessen / naarMaand(LOONDIENST.lesurenPerWeek);
  const deelEromheen = c.urenEromheen / naarMaand(LOONDIENST.urenEromheenPerWeek);
  const lessen = opTien(deelLessen * LOONDIENST.kostenLessen);
  const eromheen = opTien(deelEromheen * LOONDIENST.kostenEromheen);
  return {
    lessen,
    eromheen,
    totaal: lessen + eromheen,
    /* Het contract in uren per week dat bij deze uren hoort. */
    contractLessen: Math.round(deelLessen * LOONDIENST.contractLessen),
    contractEromheen: Math.round(deelEromheen * LOONDIENST.contractEromheen),
  };
}

/* ---- Extra: wat is de gym waard? ---- */

/* Als eigenaar krijg je loon voor het werk dat je doet en winst voor het
   risico dat je loopt. Daarom gaat van de winst (vóór het eigen loon) eerst af
   wat het kost om de eigenaar te vervangen. Wat dan per jaar overblijft,
   bepaalt de waarde: ongeveer drie keer dat bedrag, plus inventaris en
   goodwill. Richtbedragen: inventaris ongeveer € 25.000, goodwill € 10.000
   tot € 20.000. Het is een schatting, daarom afgerond op duizendtallen. */
export const WAARDE = {
  factor: 3,
  inventaris: 25000,
  goodwillVan: 10000,
  goodwillTot: 20000,
} as const;

const opDuizend = (n: number) => Math.round(n / 1000) * 1000;

/* vervangenLaag en vervangenHoog zijn de twee uitersten van getal 3, per maand. */
export function waardeVanDeGym(winstPerMaand: number, vervangenLaag: number, vervangenHoog: number) {
  const winstJaar = winstPerMaand * 12;
  const vervangenLaagJaar = vervangenLaag * 12;
  const vervangenHoogJaar = vervangenHoog * 12;
  /* Wat overblijft voor de eigenaar: het ongunstigste en het gunstigste geval. */
  const overLaag = winstJaar - vervangenHoogJaar;
  const overHoog = winstJaar - vervangenLaagJaar;
  return {
    winstJaar,
    vervangenLaagJaar,
    vervangenHoogJaar,
    overLaag,
    overHoog,
    waardeLaag: opDuizend(WAARDE.factor * Math.max(0, overLaag) + WAARDE.inventaris + WAARDE.goodwillVan),
    waardeHoog: opDuizend(WAARDE.factor * Math.max(0, overHoog) + WAARDE.inventaris + WAARDE.goodwillTot),
  };
}

/* ---- De urenladder ---- */

/* Wat een uur ongeveer kost als een ander het doet, van hoog naar laag.
   Richtbedragen, dezelfde als op de slide "wie geeft jouw lessen?" in het
   webinar. */
export type Trede = { key: string; label: string; van: number; tot: number };

export const URENLADDER: Trede[] = [
  { key: "ondernemen", label: "Ondernemen: koers, cijfers, team", van: 100, tot: 150 },
  { key: "verkopen", label: "Verkopen: intakes en gesprekken", van: 50, tot: 75 },
  { key: "lessen", label: "Lessen geven", van: 25, tot: 40 },
  { key: "regelwerk", label: "Regelwerk en administratie", van: 20, tot: 30 },
  { key: "schoonmaken", label: "Schoonmaken en klussen", van: 15, tot: 25 },
];

/* De trede waar een uurloon op staat: de hoogste trede waarvan het laagste
   bedrag niet boven het uurloon ligt. -1 betekent: onder de onderste trede. */
export function tredeVan(perUur: number): number {
  return URENLADDER.findIndex((t) => t.van <= perUur);
}

/* Welke cijfers elk kerncijfer nodig heeft. */
export const NODIG = {
  uurloon: ["salaris", "urenLessen", "urenEromheen"],
  omzetPerLes: ["omzet", "lessen"],
  vervangen: ["urenLessen", "urenEromheen", "coachPerLes"],
  waarde: ["winst", "urenLessen", "urenEromheen", "coachPerLes"],
} as const satisfies Record<string, readonly CijferKey[]>;

export type Keuze<K extends CijferKey> = {
  /** true: alle benodigde vakken zijn ingevuld, dit is het cijfer van de deelnemer. */
  eigen: boolean;
  /** De cijfers waarmee gerekend wordt: alles eigen, of alles voorbeeld. */
  c: Pick<Cijfers, K>;
  /** Vakken die nog leeg of onleesbaar zijn. */
  ontbreekt: K[];
};

/* Kiest per kerncijfer de cijfers om mee te rekenen. Zolang er één benodigd
   vak leeg is, rekenen we met het complete voorbeeld en niet met een mix van
   eigen cijfers en voorbeeldcijfers: een half eigen uitkomst lijkt echt, maar
   is het niet.
   Met omzetten reken je een ingevuld getal eerst om, bijvoorbeeld uren per
   week naar uren per maand. De uitkomst staat altijd per maand in c. */
export type Omzetten = Partial<Record<CijferKey, (n: number) => number>>;

export function kies<K extends CijferKey>(invoer: Invoer, nodig: readonly K[], omzetten?: Omzetten): Keuze<K> {
  const eigen = {} as Pick<Cijfers, K>;
  const ontbreekt: K[] = [];
  for (const k of nodig) {
    const n = leesGetal(invoer[k]);
    if (n === null || Number.isNaN(n)) { ontbreekt.push(k); continue; }
    const om = omzetten?.[k];
    eigen[k] = om ? om(n) : n;
  }
  if (ontbreekt.length === 0) return { eigen: true, c: eigen, ontbreekt };
  const voorbeeld = {} as Pick<Cijfers, K>;
  for (const k of nodig) voorbeeld[k] = VOORBEELD[k];
  return { eigen: false, c: voorbeeld, ontbreekt };
}
