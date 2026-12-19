import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import CourseComponent from '@/app/components/componentsMenu/courses'
import { collectCourses, getSiteStructure } from '@/utils/apiData'
import { pageMetadata } from '@/utils/seo'

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'Meta' })
  return pageMetadata({ title: t('coursesTitle'), description: t('coursesDescription'), path: '/courses', locale, hasChildren: true })
}

// Все курсы школы: собираются из блоков «Курсы» со всех страниц, созданных в админке
export default async function CoursesPage({ params }: Props) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'Courses' })
  const courses = collectCourses((await getSiteStructure(locale)).structure)

  return (
    <main className="min-h-screen pt-20 lg:pt-28 pb-10">
      <div className="container mx-auto px-4">
        <h1 className="!text-3xl md:!text-4xl font-bold">{t('allCourses')}</h1>
        <div className="w-20 h-1 bg-primary mt-2 rounded-full" />
        <p className="mt-4 text-black/60 max-w-2xl">{t('pageSubtitle')}</p>
      </div>

      {courses.length > 0 ? (
        <CourseComponent data={courses} />
      ) : (
        <div className="container mx-auto px-4 mt-10">
          <div className="glass-card rounded-[2rem] px-6 py-16 text-center">
            <p className="text-xl font-bold text-midnight_text">{t('emptyTitle')}</p>
            <p className="mt-2 text-black/60">{t('emptyText')}</p>
            <Link
              href="/#contact"
              className="mt-6 inline-block rounded-2xl bg-primary px-6 py-3 text-sm font-bold text-white hover:bg-secondary transition-colors"
            >
              {t('emptyAction')}
            </Link>
          </div>
        </div>
      )}
    </main>
  )
}
