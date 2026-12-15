import { useEffect, useState } from "react";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const SLIDE_DURATION_MS = 5000;
const slides = [
  "/assets/login-identity-matching.webp",
  "/assets/login-name-matching.webp",
  "/assets/login-duplicate-review.webp",
];

export default function LoginIllustrationCarousel() {
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    const preference = window.matchMedia(REDUCED_MOTION);
    let timer: number | undefined;

    function updatePlayback() {
      window.clearInterval(timer);
      if (preference.matches) return;

      timer = window.setInterval(() => {
        setActiveSlide((current) => (current + 1) % slides.length);
      }, SLIDE_DURATION_MS);
    }

    updatePlayback();
    preference.addEventListener("change", updatePlayback);
    return () => {
      preference.removeEventListener("change", updatePlayback);
      window.clearInterval(timer);
    };
  }, []);

  return (
    <div className="login-carousel" aria-hidden="true">
      <div className="login-carousel-stage">
        {slides.map((src, index) => (
          <img
            key={src}
            className={`login-illustration${index === activeSlide ? " is-active" : ""}`}
            src={src}
            alt=""
            width={1000}
            height={1000}
          />
        ))}
      </div>
    </div>
  );
}
