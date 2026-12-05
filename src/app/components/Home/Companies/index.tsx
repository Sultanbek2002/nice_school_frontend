'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import Slider from 'react-slick'
import 'slick-carousel/slick/slick.css'
import 'slick-carousel/slick/slick-theme.css'

interface Sponsor {
  imgSrc: string
  name?: string
  website?: string
}

// CAROUSEL SETTINGS
const Companies = () => {
  const t = useTranslations('Companies')
  const [techGaint, setTechGaint] = useState<Sponsor[]>([])

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await fetch('/api/data')
        if (!res.ok) throw new Error('Failed to fetch')
        const data = await res.json()
        setTechGaint(Array.isArray(data.TechGaintsData) ? data.TechGaintsData : [])
      } catch (error) {
        console.error('Error fetching service:', error)
      }
    }
    fetchData()
  }, [])

  const settings = {
    dots: false,
    infinite: true,
    slidesToShow: 4,
    slidesToScroll: 1,
    arrows: false,
    autoplay: true,
    speed: 2000,
    autoplaySpeed: 2000,
    cssEase: 'linear',
    responsive: [
      {
        breakpoint: 1024,
        settings: {
          slidesToShow: 4,
          slidesToScroll: 1,
          infinite: true,
          dots: false,
        },
      },
      {
        breakpoint: 700,
        settings: {
          slidesToShow: 2,
          slidesToScroll: 1,
          infinite: true,
          dots: false,
        },
      },
      {
        breakpoint: 500,
        settings: {
          slidesToShow: 1,
          slidesToScroll: 1,
          infinite: true,
          dots: false,
        },
      },
    ],
  }

  // Пока в админке не добавили ни одного спонсора — блок просто не показываем,
  // не показывать же пустую карусель
  if (techGaint.length === 0) return null

  const logos = techGaint.map((item, i) => {
    const logo = (
      <div className='relative mx-auto' style={{ width: 120, height: 100 }}>
        <Image src={item.imgSrc} alt={item.name || t('sponsorAlt')}
          fill sizes='120px' className='object-contain' />
      </div>
    )
    return (
      <div key={i}>
        {item.website ? (
          <a href={item.website} target='_blank' rel='noopener noreferrer' aria-label={item.name}>
            {logo}
          </a>
        ) : logo}
      </div>
    )
  })

  return (
    <section className='text-center'>
      <div className='container'>
        <div className='py-7 border-b'>
          {techGaint.length <= 4 ? (
            <div className='flex flex-wrap items-center justify-center gap-8'>
              {logos}
            </div>
          ) : (
            <Slider {...settings}>{logos}</Slider>
          )}
        </div>
      </div>
    </section>
  )
}

export default Companies
