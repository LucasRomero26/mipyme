import { Poppins } from "next/font/google";
import type { ReactNode } from "react";
import { LANG_STORAGE_KEY, type Lang } from "@/i18n/lang";
import "@/app/globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-poppins",
});

// Spanish is the default; a visitor who chose English is sent to the same page under /en before it paints.
const englishRedirect = `try{if(localStorage.getItem(${JSON.stringify(LANG_STORAGE_KEY)})==="en"){var p=location.pathname;location.replace("/en"+(p==="/"?"":p)+location.search+location.hash)}}catch(e){}`;

type Props = { lang: Lang; redirectToEnglish?: boolean; children: ReactNode };

export function RootDocument({ lang, redirectToEnglish = lang === "es", children }: Props) {
  return (
    <html lang={lang} className={poppins.variable}>
      <body>
        {redirectToEnglish && <script dangerouslySetInnerHTML={{ __html: englishRedirect }} />}
        {children}
      </body>
    </html>
  );
}
