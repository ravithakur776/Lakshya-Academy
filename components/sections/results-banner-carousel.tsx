"use client";

import { useState, useEffect, useCallback, useRef, TouchEvent } from "react";
import Image from "next/image";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { resultSlides, type ResultSlide } from "@/data/results-banner-data";
import { cn } from "@/lib/utils";

interface ResultsBannerCarouselProps {
  slides?: ResultSlide[];
  autoPlayInterval?: number;
  className?: string;
}

function CarouselArrow({
  direction,
  onClick,
  className,
  iconClassName,
}: {
  direction: "prev" | "next";
  onClick: (e: React.MouseEvent) => void;
  className?: string;
  iconClassName?: string;
}) {
  const Icon = direction === "prev" ? ChevronLeft : ChevronRight;
  const label = direction === "prev" ? "Previous result" : "Next result";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer",
        "focus:outline-none focus:ring-2 focus:ring-emerald-500",
        className
      )}
    >
      <Icon className={cn("text-emerald-950 stroke-[2.5]", iconClassName)} />
    </button>
  );
}

function PaginationDots({
  slides,
  currentIndex,
  onSelect,
  variant = "overlay",
}: {
  slides: ResultSlide[];
  currentIndex: number;
  onSelect: (index: number) => void;
  variant?: "overlay" | "bar";
}) {
  const isBar = variant === "bar";

  return (
    <div
      className={cn(
        "flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-full",
        isBar
          ? "bg-emerald-950/5 border border-emerald-950/10"
          : "bg-black/40 backdrop-blur-sm border border-white/20"
      )}
      role="tablist"
      aria-label="Carousel pagination"
    >
      {slides.map((slide, idx) => {
        const isActive = idx === currentIndex;
        return (
          <button
            key={slide.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-label={`Go to slide ${idx + 1}: ${slide.title || slide.alt}`}
            onClick={() => onSelect(idx)}
            className={cn(
              "transition-all duration-300 rounded-full cursor-pointer focus:outline-none focus:ring-1",
              isBar ? "focus:ring-emerald-600" : "focus:ring-white",
              isActive
                ? cn(
                    "w-6 sm:w-8 h-2 sm:h-2.5 shadow-xs",
                    isBar ? "bg-[#0F7A3C]" : "bg-[#EAB308]"
                  )
                : cn(
                    "w-2 sm:w-2.5 h-2 sm:h-2.5",
                    isBar
                      ? "bg-emerald-950/25 hover:bg-emerald-950/45"
                      : "bg-white/60 hover:bg-white/90"
                  )
            )}
          />
        );
      })}
    </div>
  );
}

export function ResultsBannerCarousel({
  slides = resultSlides,
  autoPlayInterval = 5000,
  className,
}: ResultsBannerCarouselProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isPaused, setIsPaused] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  // Touch handling for swipe
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);
  const minSwipeDistance = 45;

  const totalSlides = slides.length;
  const hasMultipleSlides = totalSlides > 1;

  const paginate = useCallback(
    (newDirection: 1 | -1) => {
      setDirection(newDirection);
      setCurrentIndex((prev) => {
        if (newDirection === 1) {
          return (prev + 1) % totalSlides;
        }
        return (prev - 1 + totalSlides) % totalSlides;
      });
    },
    [totalSlides]
  );

  const goToSlide = (index: number) => {
    if (index === currentIndex) return;
    setDirection(index > currentIndex ? 1 : -1);
    setCurrentIndex(index);
  };

  // Autoplay timer
  useEffect(() => {
    if (!hasMultipleSlides || isPaused) return;

    const timer = setInterval(() => {
      paginate(1);
    }, autoPlayInterval);

    return () => clearInterval(timer);
  }, [hasMultipleSlides, isPaused, autoPlayInterval, paginate]);

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      paginate(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      paginate(1);
    }
  };

  // Touch swipe handlers
  const onTouchStart = (e: TouchEvent) => {
    touchStartX.current = e.targetTouches[0].clientX;
    touchEndX.current = null;
  };

  const onTouchMove = (e: TouchEvent) => {
    touchEndX.current = e.targetTouches[0].clientX;
  };

  const onTouchEnd = () => {
    if (!touchStartX.current || !touchEndX.current) return;
    const distance = touchStartX.current - touchEndX.current;
    if (Math.abs(distance) >= minSwipeDistance) {
      if (distance > 0) {
        // Swiped left -> Next slide
        paginate(1);
      } else {
        // Swiped right -> Previous slide
        paginate(-1);
      }
    }
    touchStartX.current = null;
    touchEndX.current = null;
  };

  const slideVariants: import("framer-motion").Variants = {
    enter: (dir: number) => ({
      x: prefersReducedMotion ? 0 : dir > 0 ? "100%" : "-100%",
      opacity: 0,
    }),
    center: {
      x: 0,
      opacity: 1,
      transition: {
        x: { type: "tween", duration: 0.7, ease: "easeOut" },
        opacity: { duration: 0.7, ease: "easeOut" },
      },
    },
    exit: (dir: number) => ({
      x: prefersReducedMotion ? 0 : dir > 0 ? "-100%" : "100%",
      opacity: 0,
      transition: {
        x: { type: "tween", duration: 0.7, ease: "easeIn" },
        opacity: { duration: 0.5, ease: "easeIn" },
      },
    }),
  };

  const currentSlide = slides[currentIndex];

  if (!slides || slides.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Lakshya Academy Results Carousel"
      className={cn(
        "relative w-full overflow-hidden bg-[#063b1e] select-none",
        "border-b border-emerald-950/10 shadow-sm",
        className
      )}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      role="region"
      aria-roledescription="carousel"
      aria-live="polite"
    >
      {/* ── Slide Container with exact 5:2 (2.5:1) aspect ratio to prevent CLS ── */}
      <div
        className="relative w-full aspect-[5/2] overflow-hidden"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <AnimatePresence initial={false} custom={direction}>
          <motion.div
            key={currentSlide.id}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            className={cn(
              "absolute inset-0 w-full h-full",
              currentSlide.bgColor || "bg-[#063b1e]"
            )}
          >
            <Image
              src={currentSlide.image}
              alt={currentSlide.alt}
              fill
              priority
              unoptimized
              sizes="100vw"
              className="w-full h-full object-contain"
              draggable={false}
            />
          </motion.div>
        </AnimatePresence>

        {/* ── Desktop Overlay Navigation Arrows (hidden on mobile so banner image stays unobstructed) ── */}
        {hasMultipleSlides && (
          <>
            <CarouselArrow
              direction="prev"
              onClick={(e) => {
                e.stopPropagation();
                paginate(-1);
              }}
              className="hidden md:flex absolute left-4 lg:left-6 top-1/2 -translate-y-1/2 z-20 w-10 h-10 lg:w-11 lg:h-11 bg-white/95 hover:bg-white shadow-lg border border-black/10 backdrop-blur-sm hover:scale-105 active:scale-95 opacity-90 hover:opacity-100"
              iconClassName="w-5 h-5 lg:w-6 lg:h-6"
            />
            <CarouselArrow
              direction="next"
              onClick={(e) => {
                e.stopPropagation();
                paginate(1);
              }}
              className="hidden md:flex absolute right-4 lg:right-6 top-1/2 -translate-y-1/2 z-20 w-10 h-10 lg:w-11 lg:h-11 bg-white/95 hover:bg-white shadow-lg border border-black/10 backdrop-blur-sm hover:scale-105 active:scale-95 opacity-90 hover:opacity-100"
              iconClassName="w-5 h-5 lg:w-6 lg:h-6"
            />
          </>
        )}

        {/* ── Desktop Overlay Pagination Dots ── */}
        {hasMultipleSlides && (
          <div className="hidden md:block absolute bottom-3 lg:bottom-4 left-1/2 -translate-x-1/2 z-20">
            <PaginationDots
              slides={slides}
              currentIndex={currentIndex}
              onSelect={goToSlide}
              variant="overlay"
            />
          </div>
        )}
      </div>

      {/* ── Mobile Bottom Controls Bar (placed below image for 100% clear view) ── */}
      {hasMultipleSlides && (
        <div className="flex md:hidden items-center justify-center gap-4 py-2.5 px-4 bg-[#F7FBF8] border-t border-emerald-950/10">
          <CarouselArrow
            direction="prev"
            onClick={(e) => {
              e.stopPropagation();
              paginate(-1);
            }}
            className="w-8 h-8 bg-white hover:bg-emerald-50 border border-emerald-900/15 shadow-xs active:scale-95"
            iconClassName="w-4 h-4 text-[#064E23]"
          />

          <PaginationDots
            slides={slides}
            currentIndex={currentIndex}
            onSelect={goToSlide}
            variant="bar"
          />

          <CarouselArrow
            direction="next"
            onClick={(e) => {
              e.stopPropagation();
              paginate(1);
            }}
            className="w-8 h-8 bg-white hover:bg-emerald-50 border border-emerald-900/15 shadow-xs active:scale-95"
            iconClassName="w-4 h-4 text-[#064E23]"
          />
        </div>
      )}
    </section>
  );
}
