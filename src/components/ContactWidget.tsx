import { useEffect, useState } from 'react'
import { ArrowUpRight, Mail, MessageCircle, Phone, X } from 'lucide-react'
import { SiTelegram } from 'react-icons/si'
import { usePlayerSupportContacts } from '../lib/player-queries'

export function ContactWidget({ token, onSupport }: { token?: string; onSupport: () => void }) {
  const [open, setOpen] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [atEdge, setAtEdge] = useState(false)
  const contacts = usePlayerSupportContacts(token).data

  useEffect(() => {
    const updatePosition = () => setAtEdge(window.scrollY >= 100)
    updatePosition()
    window.addEventListener('scroll', updatePosition, { passive: true })
    return () => window.removeEventListener('scroll', updatePosition)
  }, [])

  useEffect(() => {
    if (!open) return
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open])

  if (dismissed) return null

  const whatsapp = contacts?.whatsapp?.trim()
  const whatsappHref = whatsapp ? `https://wa.me/${whatsapp.replace(/\D/g, '')}` : null
  const channels = contacts ? [
    { label: 'WhatsApp', value: contacts.whatsapp, href: whatsappHref, icon: <MessageCircle size={18} color="#25D366" aria-hidden="true" /> },
    { label: 'Telegram', value: contacts.telegram, href: 'https://t.me/' + contacts.telegram.replace(/^@/, ''), icon: <SiTelegram size={18} color="#26A5E4" aria-hidden="true" /> },
    { label: 'Call us', value: contacts.phone, href: 'tel:' + contacts.phone, icon: <Phone size={18} color="#4ADE80" aria-hidden="true" /> },
    { label: 'Email', value: contacts.email, href: 'mailto:' + contacts.email, icon: <Mail size={18} color="#F87171" aria-hidden="true" /> },
  ].filter(channel => channel.value) : []

  return <>
    {open && <button className="contact-scrim" aria-label="Close support" onClick={() => setOpen(false)} />}
    <div className="contact-widget">
      <div className={'contact-launcher' + (atEdge ? ' at-edge' : '')}>
        {open && <div className="contact-popover" role="dialog" aria-label="Contact support">
          <p>● &nbsp; Support</p><h2>How can we help?</h2>
          {channels.map(({ label, value, href, icon }) => href && <a key={label} href={href} target={href.startsWith('https:') ? '_blank' : undefined} rel="noreferrer">{icon}<span>{label}<small>{value}</small></span><ArrowUpRight size={15} /></a>)}
          {!channels.length && <p className="contact-empty">Support contact details are not available here yet.</p>}
          <button onClick={() => { setOpen(false); onSupport() }}>Browse FAQ &amp; help centre</button>
        </div>}
        {whatsappHref
          ? <a className="contact-art" href={whatsappHref} target="_blank" rel="noopener noreferrer" aria-label="Chat with support on WhatsApp"><img src="/brand/x111/whatsapp-support.webp" alt="" /></a>
          : <button className="contact-art" type="button" aria-label={open ? 'Close support' : 'Contact support'} aria-expanded={open} onClick={() => setOpen(value => !value)}><img src="/brand/x111/whatsapp-support.webp" alt="" /></button>}
        <button className="contact-dismiss" type="button" aria-label="Dismiss WhatsApp shortcut" onClick={() => { setDismissed(true); setOpen(false) }}><X size={14} strokeWidth={2.4} /></button>
      </div>
    </div>
  </>
}
