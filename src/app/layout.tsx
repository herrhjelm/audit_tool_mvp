import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Category Audit MVP",
  description: "Internal category audit tool (MVP)",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="container">
          <div style={{display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16}}>
            <a href="/"><strong>Category Audit MVP</strong></a>
            <small className="muted">No-auth test build</small>
          </div>
          {children}
        </div>
      </body>
    </html>
  );
}
