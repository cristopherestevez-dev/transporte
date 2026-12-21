import React from "react";

export const Logo = ({
  className = "",
  width = 200,
  height = 54,
  forceWhite = false,
  layout = "horizontal",
  iconOnly = false,
}) => {
  const mark = iconOnly;
  return (
    <span className={"inline-flex items-center justify-center " + className} style={{ width, height }}>
      {mark ? (
        <img src="/brand/atlasops-mark.svg" alt="Atlas Ops" className="h-full w-full object-contain dark:brightness-125" />
      ) : forceWhite ? (
        <img src="/brand/atlasops-logo-white.svg" alt="Atlas Ops" className="h-full w-full object-contain" />
      ) : (
        <>
          <img src="/brand/atlasops-logo.svg" alt="Atlas Ops" className="h-full w-full object-contain dark:hidden" />
          <img src="/brand/atlasops-logo-white.svg" alt="Atlas Ops" className="hidden h-full w-full object-contain dark:block" />
        </>
      )}
    </span>
  );
};
