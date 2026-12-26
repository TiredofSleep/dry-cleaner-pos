# The print helper

A web page cannot choose a printer. This small program on the counter computer can: the screen hands it the ticket and it prints with no box. It needs Windows and [Node.js](https://nodejs.org). If it is not running, tickets print through Chrome's print box and nothing is lost.

1. Make the folder `C:\dcpos-print` and copy into it `hub/public/print-agent.js`, `hub/public/print-text.ps1` and `setup/print-agent-loop.cmd`.
2. In PowerShell, `Get-Printer | Select Name` lists the printers.
3. Copy `setup/print-agent.config.json` to `%LOCALAPPDATA%\DcposPrintAgent\print-agent.config.json` and fill it in:
   - `hubs`: the hub's address, exactly as the screen opens it, like `https://hub.yourshop.com`. Only its pages may print.
   - `printers`: the store's number and the printer's exact Windows name. A computer that prints for two stores has two lines.
4. Run `print-agent-loop.cmd`. Put a shortcut to it in the Startup folder (Win+R, `shell:startup`) so it starts with Windows.
5. On that tablet or computer, turn on printing and the local print agent in Settings, then print the test ticket from the same screen. Its barcode must scan.

The helper does not update itself. When its files change, copy them in again.
