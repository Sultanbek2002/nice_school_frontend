export type SubmenuItem = {
  label: string
  href: string
}

export type HeaderType = {
  label: string
  href: string
  submenu?: SubmenuItem[]
  // The section got new content in the last three days (navbar badge).
  isNew?: boolean
}
export type SocialType = {
  whatsapp: string
  telegramm: string
  instagram: string
}
 
