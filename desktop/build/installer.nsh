!macro customUnInstall
  ${IfNot} ${isUpdated}
    IfSilent keepDesktopData
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Remove the encrypted local Sangram AI history, preferences and sign-in on this PC?$\r$\n$\r$\nChoose No to keep them for a future install. This cannot be undone." IDNO keepDesktopData
    Delete "$APPDATA\Sangram AI\workspace.bin"
    Delete "$APPDATA\Sangram AI\workspace.tmp"
    Delete "$APPDATA\Sangram AI\account.bin"
    Delete "$APPDATA\Sangram AI\account.tmp"
    Delete "$APPDATA\Sangram AI\arena-*.bin"
    Delete "$APPDATA\Sangram AI\arena-*.tmp"
    keepDesktopData:
  ${EndIf}
!macroend
