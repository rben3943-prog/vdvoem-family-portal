import type { Metadata } from "next";
import "./family.css";

export const metadata: Metadata = {
  title: "Вдвоём — наше пространство",
  description: "Общие планы, покупки, заботы и мечты — в одном уютном месте.",
  appleWebApp: {capable:true,title:"Вдвоём",statusBarStyle:"default"},
  icons: {
    icon: "/heart.svg",
    shortcut: "/heart.svg",
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body className="antialiased">{children}</body>
    </html>
  );
}
