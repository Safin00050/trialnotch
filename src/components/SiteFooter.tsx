export function SiteFooter() {
  return (
    <footer className="no-print mt-20 border-t border-[#2B3F59] bg-[#131D2B]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 px-4 py-8 sm:flex-row sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <a
            href="https://primuslabs.xyz"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2.5 rounded-xl border border-[#D8D3C8] bg-[#F5F3EE] px-3.5 py-2 transition-opacity hover:opacity-90"
            aria-label="Primus Labs"
          >
            <img
              src="/brand/primus-logo.svg"
              alt="Primus Labs"
              width={96}
              height={24}
              className="h-5 w-auto object-contain"
            />
          </a>
          <span className="text-xs font-medium text-[#839AB2]">
            Clinical trial records verified with Primus zkTLS
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <a
            href="https://medium.com/@primuslabs"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Primus Labs Medium"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#314E6C] bg-[#16283B] transition-colors hover:border-[#3B82C4] hover:bg-[#1B3046]"
          >
            <img src="/social/medium.svg" alt="Medium" width={16} height={16} className="h-4 w-4 object-contain" />
          </a>
          <a
            href="https://discord.com/invite/pdrNxRrApX"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Primus Labs Discord"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#314E6C] bg-[#16283B] transition-colors hover:border-[#3B82C4] hover:bg-[#1B3046]"
          >
            <img src="/social/discord.svg" alt="Discord" width={16} height={16} className="h-4 w-4 object-contain" />
          </a>
          <a
            href="https://x.com/primus_labs"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Primus Labs X"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#314E6C] bg-[#16283B] transition-colors hover:border-[#3B82C4] hover:bg-[#1B3046]"
          >
            <img src="/social/x.svg" alt="X" width={16} height={16} className="h-4 w-4 object-contain" />
          </a>
        </div>
      </div>
    </footer>
  );
}
