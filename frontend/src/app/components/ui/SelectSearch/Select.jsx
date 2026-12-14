"use client";
import Button from "@/app/components/ui/Button/button";
import { ChevronDown, Search } from "lucide-react";

import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";

/**
 * Componente combinado de Select + Input Search
 * Inspirado en la imagen de referencia.
 */
const SelectSearch = ({
  options = [],
  selectedOption,
  onOptionChange,
  searchValue,
  onSearchChange,
  onSearch,
  placeholder = "27-340147741-2",
  className = "",
  width,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });
  const selectRef = useRef(null);
  const dropdownRef = useRef(null);
  const portalRef = useRef(null);

  const handleOptionClick = (option) => {
    if (onOptionChange) onOptionChange(option);
    setIsOpen(false);
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        dropdownRef.current && 
        !dropdownRef.current.contains(event.target) &&
        (!portalRef.current || !portalRef.current.contains(event.target))
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const handleScrollOrResize = () => {
      setIsOpen(false);
    };
    if (isOpen) {
      window.addEventListener("scroll", handleScrollOrResize, true);
      window.addEventListener("resize", handleScrollOrResize);
    }
    return () => {
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && selectRef.current) {
      const rect = selectRef.current.getBoundingClientRect();
      setCoords({
        top: rect.bottom + window.scrollY,
        left: rect.left + window.scrollX,
        width: rect.width,
      });
    }
  }, [isOpen]);

  const currentOption = selectedOption || options[0];
  const hasSearch = !!(onSearchChange || onSearch || searchValue !== undefined);

  return (
    <div
      ref={selectRef}
      className={`relative flex items-center bg-white dark:bg-content1 border border-gray-300 dark:border-divider rounded-[10px] h-[40px] ${isOpen ? "z-50" : "z-10"} ${className}`}
      style={width ? { width } : undefined}
    >
      {/* Sector del Select */}
      <div
        ref={dropdownRef}
        className={`relative flex items-center h-full pl-5 pr-3 cursor-pointer ${hasSearch ? "min-w-[135px]" : "w-full"}`}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className="text-[var(--font-size-caption)] text-gray-700 dark:text-foreground/80 font-medium flex-1 mr-3 whitespace-nowrap overflow-hidden text-ellipsis">
          {currentOption?.selectedLabel || currentOption?.label}
        </span>
        <ChevronDown
          className="text-black dark:text-foreground transition-transform duration-300"
          size={16}
          style={{ transform: isOpen ? "rotate(180deg)" : "rotate(0deg)" }}
        />

        {/* Menú Desplegable con Portal */}
        {isOpen && mounted && createPortal(
          <div
            ref={portalRef}
            style={{
              position: "absolute",
              top: `${coords.top + 6}px`,
              left: `${coords.left}px`,
              width: `${coords.width}px`,
            }}
            className="bg-white dark:bg-content1 border border-gray-200 dark:border-divider rounded-[10px] shadow-lg z-[9999] py-1 max-h-60 overflow-y-auto animate-in fade-in zoom-in duration-200"
          >
            {options.map((opt, index) => (
              <div
                key={index}
                className="px-4 py-2.5 text-[var(--font-size-caption)] text-gray-700 dark:text-foreground/80 hover:bg-[var(--color-primary-light)] cursor-pointer whitespace-nowrap"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOptionClick(opt);
                }}
              >
                {opt.label}
              </div>
            ))}
          </div>,
          document.body
        )}
      </div>

      {hasSearch && (
        <>
          {/* Divisor Vertical */}
          <div className="w-[1px] h-5 bg-gray-300 dark:bg-divider"></div>

          {/* Sector del Input de Búsqueda */}
          <input
            type="text"
            className="flex-1 h-full px-4 text-[var(--font-size-caption)] text-gray-700 dark:text-foreground/80 bg-transparent outline-none placeholder:text-gray-300 dark:placeholder:text-foreground/30"
            placeholder={placeholder}
            value={searchValue}
            onChange={(e) => onSearchChange && onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && onSearch) onSearch();
            }}
          />

          {/* Ícono de Búsqueda */}
          <Button aria-label="Buscar" native
            type="button"
            className="pr-5 pl-2 h-full flex items-center justify-center text-[var(--color-primary)] hover:text-blue-800 transition-colors focus:outline-none"
            onClick={() => onSearch && onSearch()}
          >
            <Search size={20} />
          </Button>
        </>
      )}
    </div>
  );
};

export default SelectSearch;
