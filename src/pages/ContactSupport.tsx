import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { MessageCircle, Mail, Phone, Send } from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import Seo from "@/components/seo/Seo";

const ContactSupport = () => {
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();

    if (!trimmedName || !trimmedEmail || !trimmedMessage) {
      toast.error("Please fill in all fields");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      toast.error("Please enter a valid email address");
      return;
    }
    if (trimmedMessage.length > 3000) {
      toast.error("Message is too long (3000 characters max)");
      return;
    }

    setSending(true);
    // Only confirm after the message is actually stored, so no enquiry is silently lost
    const { error } = await supabase.from("contact_messages").insert({
      user_id: user?.id ?? null,
      name: trimmedName,
      email: trimmedEmail,
      message: trimmedMessage,
    });
    setSending(false);

    if (error) {
      console.error("contact_messages insert failed", error);
      toast.error("We couldn't send your message. Please email support@sokofresh.rw or try again.");
      return;
    }

    toast.success("Your message has been sent! We'll get back to you soon.");
    setName(""); setEmail(""); setMessage("");
  };

  return (
    <div className="min-h-screen bg-background">
      <Seo title="Contact Support" description="Reach the SokoFresh team by form, email or WhatsApp." path="/contact" />
      <Header />
      <main className="container py-8 max-w-2xl">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="mb-8 text-center">
            <h1 className="text-3xl font-bold text-foreground">Contact Support</h1>
            <p className="mt-2 text-muted-foreground">We're here to help. Reach out via form, email, or WhatsApp.</p>
          </div>

          <div className="grid gap-6 sm:grid-cols-3 mb-8">
            <div className="rounded-xl border bg-card p-5 text-center">
              <Mail className="mx-auto h-8 w-8 text-primary mb-2" />
              <p className="font-semibold text-foreground">Email</p>
              <a href="mailto:support@sokofresh.rw" className="text-sm text-primary hover:underline">support@sokofresh.rw</a>
            </div>
            <div className="rounded-xl border bg-card p-5 text-center">
              <Phone className="mx-auto h-8 w-8 text-primary mb-2" />
              <p className="font-semibold text-foreground">Phone</p>
              <a href="tel:+250787394116" className="text-sm text-primary hover:underline">+250 787394116</a>
            </div>
            <div className="rounded-xl border bg-card p-5 text-center">
              <MessageCircle className="mx-auto h-8 w-8 text-primary mb-2" />
              <p className="font-semibold text-foreground">WhatsApp</p>
              <a href="https://wa.me/250787394116" target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline">Chat with us</a>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="rounded-xl border bg-card p-6 space-y-4">
            <h2 className="text-lg font-semibold text-foreground">Send us a message</h2>
            <div>
              <Label htmlFor="contact-name">Your Name</Label>
              <Input id="contact-name" name="name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} className="mt-1" required />
            </div>
            <div>
              <Label htmlFor="contact-email">Email Address</Label>
              <Input id="contact-email" name="email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className="mt-1" required />
            </div>
            <div>
              <Label htmlFor="contact-message">Message</Label>
              <Textarea id="contact-message" name="message" value={message} onChange={e => setMessage(e.target.value)} className="mt-1" rows={5} maxLength={3000} required placeholder="How can we help?" />
              <p className="mt-1 text-xs text-muted-foreground">{message.length}/3000 characters</p>
            </div>
            <Button type="submit" disabled={sending} className="w-full rounded-xl" size="lg">
              <Send className="h-4 w-4 mr-2" /> {sending ? "Sending..." : "Send Message"}
            </Button>
          </form>
        </motion.div>
      </main>
      <Footer />
    </div>
  );
};

export default ContactSupport;
