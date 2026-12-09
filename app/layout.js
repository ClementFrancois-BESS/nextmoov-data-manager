export const metadata = { title: 'NEXTMOOV Data Manager' };
export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body style={{ margin: 0, background: '#070809', color: '#eef2ef', fontFamily: 'Inter, system-ui, sans-serif' }}>{children}</body>
    </html>
  );
}
