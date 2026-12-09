import Link from "next/link";
import { Wordmark } from "./site-header";

export function SiteFooter() {
  return <footer className="site-footer">
    <div className="site-footer-inner"><Wordmark />
      <nav aria-label="Footer navigation"><Link href="/studio">Studio</Link><Link href="/learn">Learn</Link></nav>
    </div>
  </footer>;
}
