import type { Metadata } from "next";
import "./styles.css";
export const metadata: Metadata = { title: "Indoor Golf Solutions | Quote Builder", description: "Local simulator quote workflow" };
export default function Layout({children}:{children:React.ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
