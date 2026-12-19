// Все картинки <Image> идут через этот загрузчик (см. images в next.config.mjs).
// Загруженные в админке фото уменьшает backend (GET /img/<файл>?w=<ширина>):
// штатное сжатие Next.js не работает на процессоре нашего сервера.
// Картинки из public/ и с чужих сайтов отдаются как есть.
export default function imageLoader({ src, width }: { src: string; width: number; quality?: number }): string {
  const file = src.match(/\/uploads\/images\/([^/?#]+\.(?:png|jpe?g|webp))$/i)
  if (file) return `/go-backend/img/${file[1]}?w=${width}`
  // Старые записи хранят адрес с IP сервера — берём файл через сам сайт
  const upload = src.match(/(\/uploads\/.+)/)
  return upload ? upload[1] : src
}

/** То же для обычного <img>: адрес уменьшенной копии нужной ширины. */
export const imgUrl = (src: string | undefined | null, width: number) => (src ? imageLoader({ src, width }) : '')
