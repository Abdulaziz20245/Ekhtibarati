/**
 * The person behind the site, shown on /about and in the footer.
 * Leave MAKER as null to hide the maker card and the "Made by" line.
 */
export type MakerLinkKind = "github" | "linkedin" | "x" | "instagram" | "website";

export interface Maker {
  name: { ar: string; en: string };
  /** One to three short lines. */
  bio: { ar: string; en: string };
  /** Path under /public, for example "/brand/maker.jpg". */
  photo?: string;
  /** handle is shown next to the label, for example "@a8q.3". */
  links: { kind: MakerLinkKind; url: string; label: string; handle?: string }[];
}

export const MAKER: Maker | null = {
  name: { ar: "عبدالعزيز صالح", en: "Abdulaziz Saleh" },
  bio: {
    ar: "طالب علوم حاسب في جامعة الملك فهد للبترول والمعادن، في السنة الثالثة. شغوف بالذكاء الاصطناعي وتعلّم الآلة والرؤية الحاسوبية.\nبنيت «اختباراتي» ليبقى جدول الاختبارات النهائية أمام الطلاب على الشاشة الرئيسية.",
    en: "Computer Science student at KFUPM, in my junior year. Passionate about artificial intelligence, machine learning and computer vision.\nI built MyExams so students can keep their final exam schedule on their home screen.",
  },
  photo: "/brand/maker.jpg",
  links: [
    { kind: "github", url: "https://github.com/Abdulaziz20245", label: "GitHub", handle: "Abdulaziz20245" },
    { kind: "linkedin", url: "https://www.linkedin.com/in/abdulaziz-saleh-4215721a9/", label: "LinkedIn" },
    { kind: "instagram", url: "https://www.instagram.com/a8q.3/", label: "Instagram", handle: "@a8q.3" },
  ],
};
