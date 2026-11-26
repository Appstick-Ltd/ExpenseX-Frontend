'use client';
import React, { useEffect, useRef, useState } from 'react';

export const CursorGlow: React.FC = () => {
  const [position, setPosition] = useState({ x: -100, y: -100 });
  const [isVisible, setIsVisible] = useState(false);
  const visibleRef = useRef(false);

  useEffect(() => {
    // Disable on touch devices (phones and tablets) to save mobile GPU/CPU
    if (window.matchMedia && (window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(hover: none)').matches)) {
      return;
    }

    let ticking = false;

    const handleMouseMove = (e: MouseEvent) => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          setPosition({ x: e.clientX, y: e.clientY });
          if (!visibleRef.current) {
            visibleRef.current = true;
            setIsVisible(true);
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    const handleMouseLeave = () => {
      visibleRef.current = false;
      setIsVisible(false);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  if (!isVisible) return null;

  return (
    <div
      style={{
        position: 'fixed',
        left: 0,
        top: 0,
        transform: `translate(${position.x - 250}px, ${position.y - 250}px)`,
        width: '500px',
        height: '500px',
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(109, 61, 245, 0.12) 0%, rgba(255, 90, 54, 0.04) 45%, transparent 70%)',
        pointerEvents: 'none',
        zIndex: 9999,
        transition: 'transform 0.08s ease-out',
        mixBlendMode: 'screen',
      }}
    />
  );
};
