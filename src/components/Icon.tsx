// Every icon in the designs, drawn inline so they take currentColor and need no network.
import type { ReactNode, SVGProps } from "react";

type P = { size?: number } & Omit<SVGProps<SVGSVGElement>, "width" | "height">;
const stroke = (w: number, children: ReactNode, join = true) => function I({ size = 20, ...rest }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin={join ? "round" : undefined} aria-hidden="true" focusable="false" {...rest}>
      {children}
    </svg>
  );
};

/** Right / correct */
export const TickIcon = stroke(3.5, <path d="M5 12.5l4.5 4.5L19 7.5" />);
/** Not yet, on a marking tile */
export const CrossIcon = stroke(3.5, <path d="M6 6l12 12M18 6L6 18" />);
/** Close */
export const CloseIcon = stroke(2.6, <path d="M6 6l12 12M18 6L6 18" />);
/** Not yet, as a word state */
export const RingIcon = stroke(3.5, <circle cx="12" cy="12" r="6.5" />);
/** Slipped */
export const DownIcon = stroke(3.5, <path d="M12 4v15M6 13l6 6 6-6" />);
/** Not checked */
export const DashIcon = stroke(3.5, <path d="M7 12h10" />);
export const BackIcon = stroke(2.8, <path d="M15 5l-7 7 7 7" />);
export const ArrowRightIcon = stroke(2.8, <path d="M5 12h14M13 6l6 6-6 6" />);
export const ChevronDownIcon = stroke(2.8, <path d="M6 9l6 6 6-6" />);
export const ChevronRightIcon = stroke(2.8, <path d="M9 6l6 6-6 6" />);
export const PlusIcon = stroke(2.8, <path d="M12 5v14M5 12h14" />);
export const EyeIcon = stroke(2.2, <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>);
export const CalendarIcon = stroke(2.2, <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></>);
export const JourneyIcon = stroke(2.2, <><circle cx="5" cy="17" r="2.5" /><circle cx="12" cy="12" r="2.5" /><circle cx="19" cy="7" r="2.5" /></>);
export const PrintIcon = stroke(2.2, <path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z" />);
export const MoreIcon = stroke(2.2, <><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></>, false);
export const GearIcon = stroke(2.2, <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" /></>);

/** Secure */
export function StarIcon({ size = 18, ...rest }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" {...rest}>
      <path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" />
    </svg>
  );
}
