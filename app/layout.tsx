import type { Metadata } from "next";
import "./family.css";

export const metadata: Metadata = {
  title: "Вдвоём — наше пространство",
  description: "Общие планы, покупки, заботы и мечты — в одном уютном месте.",
  icons: {
    icon: "/heart.svg",
    shortcut: "/heart.svg",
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
