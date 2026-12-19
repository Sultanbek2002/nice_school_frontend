'use client'

import React, { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import Image from 'next/image'
import { Icon } from '@iconify/react'
import { makeSlug } from '@/utils/apiData'

interface CoursesProps {
    data?: any;
    title?: string;
}

const CourseComponent: React.FC<CoursesProps> = ({ data, title }) => {
    const t = useTranslations('Courses');
    const courses = Array.isArray(data) ? data : [];
    const [search, setSearch] = useState('');

    if (courses.length === 0) return null;

    const q = search.trim().toLowerCase();
    const filtered = q
        ? courses.filter((c: any) =>
            (c.title || '').toLowerCase().includes(q) ||
            (c.description || '').toLowerCase().includes(q) ||
            (c.skills || '').toLowerCase().includes(q)
          )
        : courses;

    return (
        <section id='courses' className='scroll-mt-12 py-16 bg-transparent'>
            <div className='container mx-auto px-4'>
                {/* Header row: title + search */}
                <div className='flex flex-col sm:flex-row sm:items-center gap-4 mb-8'>
                    {title && (
                        <h2 className='text-2xl md:text-3xl lg:text-4xl font-bold text-midnight_text shrink-0'>
                            {title}
                        </h2>
                    )}
                    <div className={`relative ${title ? 'sm:ml-auto sm:w-72' : 'max-w-sm'} w-full`}>
                        <div className='absolute inset-y-0 left-4 flex items-center pointer-events-none'>
                            <Icon icon='solar:magnifer-bold' className='text-gray-400' width={16} />
                        </div>
                        <input
                            type='text'
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder={t('searchPlaceholder')}
                            className='w-full pl-10 pr-9 py-2.5 rounded-2xl border border-gray-200 bg-white text-sm font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary/40 placeholder:text-gray-300 shadow-sm'
                        />
                        {search && (
                            <button
                                onClick={() => setSearch('')}
                                className='absolute inset-y-0 right-3 flex items-center text-gray-400 hover:text-gray-600 transition-colors'
                            >
                                <Icon icon='solar:close-circle-bold' width={16} />
                            </button>
                        )}
                    </div>
                </div>

                {filtered.length === 0 ? (
                    <div className='text-center py-14'>
                        <div className='text-5xl mb-3'>🔍</div>
                        <p className='text-gray-400 font-bold'>{t('noResults', { query: search })}</p>
                    </div>
                ) : (
                <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8'>
                    {filtered.map((item: any, i: number) => {
                        // 2. Генерируем slug внутри map для каждого курса отдельно
                        const courseSlug = item._slug ?? makeSlug(item.title);
                        const detailUrl = `/courses/${courseSlug}`;
                        

                        return (
                            <div
                                key={i}
                                className='frost-card group bg-white shadow-sm hover:shadow-2xl hover:-translate-y-1 rounded-[2rem] overflow-hidden border border-gray-100 transition-all duration-500 flex flex-col h-full'
                            >
                                {/* Изображение курса с маленьким отступом */}
                                <div className='p-2 pb-0'>
                                    <div className='relative h-56 w-full rounded-[2rem] overflow-hidden shadow-inner'>
                                        {item.mainImage ? (
                                            <Image
                                                src={item.mainImage}
                                                alt={item.title}
                                                fill
                                                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                                                className='object-cover transition-transform duration-700 group-hover:scale-110'
                                            />
                                        ) : (
                                            <div className='absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary/15 to-primary/5'>
                                                <Icon icon='solar:book-bold' className='text-primary/40' width={56} />
                                            </div>
                                        )}

                                        <div className='absolute bottom-3 left-3 bg-white/80 backdrop-blur-md px-3 py-1 rounded-xl shadow-sm'>
                                            <p className='text-midnight_text text-[10px] font-bold uppercase tracking-tight'>
                                                {t('ageFrom', { age: item.targetAud })}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <div className='p-6 flex flex-col flex-grow'>
                                    <div className="mb-6">
                                        <h4 className='text-2xl font-bold text-midnight_text group-hover:text-primary transition-colors line-clamp-1'>
                                            {item.title}
                                        </h4>
                                        <p className='text-sm text-gray-500 mt-3 line-clamp-2 leading-relaxed'>
                                            {item.description}
                                        </p>
                                    </div>

                                    <div className='mt-auto space-y-4'>
                                        <div className='flex items-center justify-between py-4 border-t border-gray-50'>
                                            <div className='flex items-center gap-2'>
                                                <Icon icon='solar:clock-circle-bold' className='text-primary text-2xl' />
                                                <span className='text-sm font-bold text-midnight_text uppercase tracking-tight'>
                                                    {t('durationMonths', { months: item.duration })}
                                                </span>
                                            </div>
                                            {item.isPublic && (
                                                <span className="flex h-2 w-2 rounded-full bg-green-500 animate-pulse"></span>
                                            )}
                                        </div>

                                        <div className='flex items-center gap-3 bg-gray-50 p-3 rounded-2xl'>
                                            <Icon
                                                icon='solar:star-fall-minimalistic-bold'
                                                className='text-primary text-xl flex-shrink-0'
                                            />
                                            <p className='text-[11px] font-bold text-gray-400 uppercase leading-none truncate'>
                                                {item.skills || t('generalEducation')}
                                            </p>
                                        </div>
                                    </div>

                                    <Link
                                        href={detailUrl}
                                        className="mt-6 w-full py-4 bg-white border-2 border-primary text-primary font-bold rounded-2xl text-center group-hover:bg-primary group-hover:text-white transition-all duration-300 block"
                                    >
                                        {t('fullInfo')}
                                    </Link>
                                </div>
                            </div>
                        );
                    })}
                </div>
                )}
            </div>
        </section>
    );
}

export default CourseComponent;