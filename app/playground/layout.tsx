import Footer from "@/components/consumer/UI/footer";
import Header from "@/components/MenuBuilder/Header";
import NavbarServer from "@/components/MenuBuilder/NavbarServer";

export default function PlayGroundLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="flex-1">
      <Header />
      <NavbarServer />
      {children}
       <Footer />
    </main>
  );
}
