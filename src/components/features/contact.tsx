import { EnvelopeSimple, Phone, WhatsappLogo } from "@phosphor-icons/react/dist/ssr";
import { contactLinks } from "@/lib/calc";
import { buttonClass } from "../ui";

export function ContactButtons({ phone, email, countryCode, name }: { phone: string; email?: string; countryCode: string | null; name: string }) {
  const links = contactLinks(phone, countryCode);
  if (!links && !email) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {links && <a href={links.tel} className={buttonClass({ size: "sm" })} aria-label={`Call ${name}`}><Phone size={15} />Call</a>}
      {links?.whatsapp && <a href={links.whatsapp} target="_blank" rel="noopener noreferrer" className={buttonClass({ size: "sm" })} aria-label={`WhatsApp ${name}`}><WhatsappLogo size={15} />WhatsApp</a>}
      {email && <a href={`mailto:${email}`} className={buttonClass({ size: "sm" })} aria-label={`Email ${name}`}><EnvelopeSimple size={15} />Email</a>}
    </div>
  );
}
