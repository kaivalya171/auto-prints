export type KioskLang = 'en' | 'hi';

export interface KioskCopy {
  langName: string;
  openNow: string;
  counterPaused: string;
  bwLabel: string;
  colorLabel: string;
  perPage: string;
  autoDeleteBadge: string;
  pausedBanner: string;
  noticePrefix: string;
  // Stepper
  step1Label: string;
  step2Label: string;
  step3Label: string;
  // Step 1
  resumeBannerLabel: string;
  resumeContinue: string;
  uploadingTitle: string;
  dropTitle: string;
  uploadTitle: string;
  uploadSubtitle: string;
  upToLimit: string;
  chooseFileBtn: string;
  scanCameraBtn: string;
  privacyTitle: string;
  privacyDesc: string;
  privacyTag: string;
  noWhatsappTitle: string;
  noWhatsappDesc: string;
  noWhatsappTag: string;
  // Studio
  studioTitle: string;
  studioSubtitle: string;
  scanNextBtn: string;
  addMoreBtn: string;
  clearBtn: string;
  pagesAddedLabel: string;
  chooseTypeLabel: string;
  moreLayoutsToggle: string;
  hideMoreLayoutsToggle: string;
  resizeTitle: string;
  fitLabel: string;
  fitWholeBtn: string;
  cropFillBtn: string;
  filterLabel: string;
  filterOrig: string;
  filterScanBw: string;
  filterCrispColor: string;
  previewLabel: string;
  sheetWord: string;
  sheetsWord: string;
  ofWord: string;
  prevBtn: string;
  nextBtn: string;
  buildingPdfBtn: string;
  createPdfBtn: string;
  pageWord: string;
  pagesWord: string;
  photoWord: string;
  photosWord: string;
  // Studio layouts
  layouts: Record<
    | 'single_full'
    | 'id_card_dual'
    | 'collage_2up'
    | 'collage_2up_landscape'
    | 'collage_4up'
    | 'collage_6up'
    | 'collage_9up'
    | 'passport_grid'
    | 'stamp_grid',
    { label: string; desc: string }
  >;
  // Step 2
  editLayoutBtn: string;
  changeFileBtn: string;
  zoomBtn: string;
  privacyFooterActive: string;
  autoWipeTag: string;
  tonerPauseTitle: string;
  tonerPauseDesc: string;
  resumesSoon: string;
  sec1Color: string;
  bwNormalDesc: string;
  colorPrintTitle: string;
  colorDesc: string;
  colorRefilling: string;
  colorEmptyNote: string;
  sec2Sides: string;
  bothSides: string;
  bothSidesDesc: string;
  oneSide: string;
  oneSideDesc: string;
  sheetsCountWord: string;
  sheetCountWord: string;
  sec3Copies: string;
  copyWord: string;
  copiesWord: string;
  moreOptionsBtn: string;
  lessOptionsBtn: string;
  allPagesShort: string;
  customPagesShort: string;
  perSheetShort: string;
  sec4Pages: string;
  allPagesBtn: string;
  customRangeBtn: string;
  customPlaceholder: string;
  firstNPages: string;
  oddPages: string;
  evenPages: string;
  sec5PerSheet: string;
  sheet1Label: string;
  sheet1Sub: string;
  sheet2Label: string;
  sheet2Sub: string;
  sheet4Label: string;
  sheet4Sub: string;
  sec6PaperSize: string;
  rateLabel: string;
  paperUsedLabel: string;
  turnaroundLabel: string;
  turnaroundTime: string;
  totalPayableLabel: string;
  bulkDiscountLabel: string;
  bulkOfferHint: string;
  duplexExtraShort: string;
  payOnlineTitle: string;
  payOnlinePrimary: string;
  verifyingPay: string;
  directAppsLabel: string;
  showQrBtn: string;
  orWord: string;
  payCashBtn: string;
  cashOnlyTitle: string;
  cashBadge: string;
  cashHint: string;
  cashShort: string;
  payShort: string;
  waitShort: string;
  totalShort: string;
  // UPI Modal
  ticketWord: string;
  scanPayTitle: string;
  payToLabel: string;
  copyBtn: string;
  copiedBtn: string;
  soundboxAutoHint: string;
  openGatewayBtn: string;
  openUpiAppBtn: string;
  saveQrBtn: string;
  utrWaitTitle: string;
  utrWaitDesc: string;
  checkPaidBtn: string;
  checkingBtn: string;
  utrAskDirect: string;
  utrAskManual: string;
  utrExample: string;
  utrSubmitBtn: string;
  utrCantFindHint: string;
  // Step 3
  statusCancelledBadge: string;
  statusFailedBadge: string;
  statusDeclinedBadge: string;
  statusWaitBadge: string;
  statusCashWaitBadge: string;
  statusCashPaidBadge: string;
  statusUpiPaidBadge: string;
  headingCancelled: string;
  headingFailed: string;
  headingDeclined: string;
  headingCashWait: string;
  headingUpiWait: string;
  headingComplete: string;
  headingPrinting: string;
  subCancelled: string;
  subFailed: string;
  subCashWait: string;
  subUpiWait: string;
  subPrinting: string;
  chooseAgainBtn: string;
  trackUploaded: string;
  trackUploadedSub: string;
  trackPaidCashWait: string;
  trackPaidUpiWait: string;
  trackPaidCashDone: string;
  trackPaidUpiDone: string;
  trackPaidDeclined: string;
  trackDeclinedSub: string;
  trackWaitOperator: string;
  trackConfirmed: string;
  trackAutoVerified: string;
  trackPrintCancelled: string;
  trackPrintFailed: string;
  trackPrintHold: string;
  trackPrintDone: string;
  trackPrintingNow: string;
  trackHoldNote: string;
  trackSpoolNote: string;
  trackCollectRefund: string;
  trackCollectReady: string;
  trackCollectWait: string;
  showTicketNote: string;
  purgedDoneNote: string;
  purgedPendingNote: string;
  yourTokenLabel: string;
  copyTokenBtn: string;
  counterDeskLabel: string;
  counterDeskName: string;
  counterDeskSub: string;
  printAnotherBtn: string;
  footerBrand: string;
  footerVerified: string;
}

export const KIOSK_COPY: Record<KioskLang, KioskCopy> = {
  en: {
    langName: 'English',
    openNow: 'Open Now',
    counterPaused: 'Counter Paused',
    bwLabel: 'Black & White',
    colorLabel: 'Color',
    perPage: '/pg',
    autoDeleteBadge: 'Deleted after print',
    pausedBanner: 'This print counter is temporarily paused. Please ask the shopkeeper.',
    noticePrefix: 'Notice:',
    step1Label: '1. File / Photo',
    step2Label: '2. Options & Pay',
    step3Label: '3. Print',
    resumeBannerLabel: 'Selected:',
    resumeContinue: 'Continue',
    uploadingTitle: 'Preparing Your File...',
    dropTitle: 'Drop File Here',
    uploadTitle: 'Select Document or Photo',
    uploadSubtitle: 'Print PDFs, Photos, Aadhaar Card, Word or Excel directly from your phone',
    upToLimit: 'Max 50MB',
    chooseFileBtn: 'Choose File / Photo',
    scanCameraBtn: 'Take Photo (Camera)',
    privacyTitle: '100% Private',
    privacyDesc: 'Your file is deleted automatically as soon as printing finishes.',
    privacyTag: 'Auto-Deleted',
    noWhatsappTitle: 'No WhatsApp Needed',
    noWhatsappDesc: 'No number saving or waiting for the shopkeeper to open WhatsApp.',
    noWhatsappTag: 'Fast & Direct',
    studioTitle: 'Photo & ID Layout',
    studioSubtitle: 'Add more pages, pick ID card or photo layout, or adjust size.',
    scanNextBtn: '+ Next Photo',
    addMoreBtn: '+ Add More',
    clearBtn: 'Reset',
    pagesAddedLabel: 'Pages Added',
    chooseTypeLabel: 'Choose Print Type',
    moreLayoutsToggle: 'More Grids, Resize & Clarity',
    hideMoreLayoutsToggle: 'Hide Extra Options',
    resizeTitle: 'Photo Size on Paper',
    fitLabel: 'Crop / Fit:',
    fitWholeBtn: 'Show Full Photo',
    cropFillBtn: 'Fill Box',
    filterLabel: 'Photo Clarity:',
    filterOrig: 'Original',
    filterScanBw: 'Clear B&W Scan',
    filterCrispColor: 'Bright Color',
    previewLabel: 'Paper Preview',
    sheetWord: 'Sheet',
    sheetsWord: 'Sheets',
    ofWord: 'of',
    prevBtn: '← Prev',
    nextBtn: 'Next →',
    buildingPdfBtn: 'Preparing Print...',
    createPdfBtn: 'Done — Continue to Print',
    pageWord: 'Page',
    pagesWord: 'Pages',
    photoWord: 'photo',
    photosWord: 'photos',
    layouts: {
      single_full: { label: 'Full Page', desc: '1 photo per page' },
      id_card_dual: { label: 'Aadhaar / ID Card', desc: 'Front & back on 1 page' },
      passport_grid: { label: 'Passport Photos', desc: '8 small photos on 1 page' },
      collage_2up: { label: '2 Photos / Page', desc: 'Top & bottom on 1 page' },
      collage_2up_landscape: { label: '2 Side-by-Side', desc: 'Wide book/slide style' },
      collage_4up: { label: '4 Photos Grid', desc: '4 photos on 1 page' },
      collage_6up: { label: '6 Photos Grid', desc: '6 photos on 1 page' },
      collage_9up: { label: '9 Photos Grid', desc: '9 photos on 1 page' },
      stamp_grid: { label: '16 Stamp Size', desc: '16 tiny photos on 1 page' },
    },
    editLayoutBtn: 'Edit Photos',
    changeFileBtn: 'Change',
    zoomBtn: 'Zoom',
    privacyFooterActive: 'Private Print Active',
    autoWipeTag: 'Auto-deleted after print',
    tonerPauseTitle: 'Printer Toner Refill in Progress',
    tonerPauseDesc: 'Refilling ink (~2 mins). Payments are paused temporarily.',
    resumesSoon: 'Resumes ~2m',
    sec1Color: '1. Black & White or Color?',
    bwNormalDesc: 'Regular black ink print',
    colorPrintTitle: 'Color Print',
    colorDesc: 'Color photo / chart',
    colorRefilling: 'Refilling (~5m)',
    colorEmptyNote: 'Color ink is being refilled. Black & White printing is available.',
    sec2Sides: '2. Print Both Sides or One Side?',
    bothSides: 'Both Sides',
    bothSidesDesc: 'Front & back (fewer sheets)',
    oneSide: 'One Side Only',
    oneSideDesc: 'Printed on front only',
    sheetsCountWord: 'sheets',
    sheetCountWord: 'sheet',
    sec3Copies: '3. How Many Copies?',
    copyWord: 'copy',
    copiesWord: 'copies',
    moreOptionsBtn: 'More Print Options (Pages / Size / Rotate)',
    lessOptionsBtn: 'Hide Extra Options',
    allPagesShort: 'All pages',
    customPagesShort: 'Custom pages',
    perSheetShort: 'per sheet',
    sec4Pages: 'Which Pages to Print?',
    allPagesBtn: 'All Pages',
    customRangeBtn: 'Pick Specific Pages',
    customPlaceholder: 'e.g. 1-3, 5',
    firstNPages: 'First',
    oddPages: 'Odd (1,3,5)',
    evenPages: 'Even (2,4,6)',
    sec5PerSheet: 'Pages on One Paper Sheet',
    sheet1Label: '1 Page',
    sheet1Sub: 'Normal size',
    sheet2Label: '2 Pages',
    sheet2Sub: 'Side by side',
    sheet4Label: '4 Pages',
    sheet4Sub: 'Small 2×2 grid',
    sec6PaperSize: 'Paper Size',
    rateLabel: 'Print Cost:',
    paperUsedLabel: 'Paper Sheets:',
    turnaroundLabel: 'Print Time:',
    turnaroundTime: '~1-2 mins',
    totalPayableLabel: 'Total to Pay:',
    bulkDiscountLabel: 'Bulk Discount',
    bulkOfferHint: 'Bulk Offer:',
    duplexExtraShort: '+duplex',
    payOnlineTitle: 'Choose How to Pay',
    payOnlinePrimary: 'Pay Online via UPI',
    verifyingPay: 'Checking Payment...',
    directAppsLabel: 'Or open UPI app directly:',
    showQrBtn: 'Show UPI QR Code',
    orWord: 'OR',
    payCashBtn: 'Pay Cash at Counter',
    cashOnlyTitle: 'Cash Payment at Counter',
    cashBadge: 'Counter Okays',
    cashHint: 'If paying cash, hand money to the shopkeeper and show your ticket number.',
    cashShort: 'Cash',
    payShort: 'Pay',
    waitShort: 'Wait...',
    totalShort: 'Total:',
    ticketWord: 'Ticket:',
    scanPayTitle: 'Scan & Pay with Any UPI App',
    payToLabel: 'Paying to',
    copyBtn: 'Copy',
    copiedBtn: 'Copied',
    soundboxAutoHint: 'Soundbox Auto-Print ON: pay exact amount & printing starts automatically.',
    openGatewayBtn: 'Open Payment Page',
    openUpiAppBtn: 'Open UPI App',
    saveQrBtn: 'Save QR Image',
    utrWaitTitle: 'Shopkeeper Checking Payment...',
    utrWaitDesc: 'sent to counter. Printing starts automatically as soon as shopkeeper approves.',
    checkPaidBtn: 'I Have Paid — Check Now',
    checkingBtn: 'Checking...',
    utrAskDirect: 'After paying, enter the 12-digit UTR / UPI Ref No. shown in your payment app:',
    utrAskManual: 'Or enter 12-digit UTR / Ref No.:',
    utrExample: '12-digit number (e.g. 412345678901)',
    utrSubmitBtn: 'Submit & Print',
    utrCantFindHint: 'Trouble finding 12-digit number? Close this box and tap "Pay Cash at Counter".',
    statusCancelledBadge: 'Cancelled & Refunded',
    statusFailedBadge: 'Printer Issue — Ask Shopkeeper',
    statusDeclinedBadge: 'Not Approved — Try Again',
    statusWaitBadge: 'Waiting for Shopkeeper Approval',
    statusCashWaitBadge: 'Pay Cash at Counter',
    statusCashPaidBadge: 'Cash Approved',
    statusUpiPaidBadge: 'Paid via UPI',
    headingCancelled: 'Order Cancelled & Refunded',
    headingFailed: 'Printer Needs Help — Ask Shopkeeper',
    headingDeclined: 'Payment Not Confirmed',
    headingCashWait: 'Pay Cash to Shopkeeper to Start Print',
    headingUpiWait: 'Waiting for Shopkeeper to Confirm',
    headingComplete: 'Print Complete — Take Your Pages!',
    headingPrinting: 'Printing Your Document Now...',
    subCancelled: 'Cancelled by counter. Collect any refund from the shopkeeper.',
    subFailed: 'Please show your ticket number to the shopkeeper to print it.',
    subCashWait: 'Give the cash to the shopkeeper and tell them your Ticket Number below. Print starts right after.',
    subUpiWait: 'Waiting for the shopkeeper to click Approve on their screen.',
    subPrinting: 'Your document has been sent directly to the printer.',
    chooseAgainBtn: 'Choose Cash / UPI Again',
    trackUploaded: 'File Ready',
    trackUploadedSub: 'File uploaded safely',
    trackPaidCashWait: 'Cash Approval Pending',
    trackPaidUpiWait: 'Checking Payment',
    trackPaidCashDone: 'Cash Confirmed',
    trackPaidUpiDone: 'Payment Received',
    trackPaidDeclined: 'Payment Declined',
    trackDeclinedSub: 'Go back and try UPI again or pay Cash',
    trackWaitOperator: 'Shopkeeper will click Approve & Print',
    trackConfirmed: 'Approved by counter',
    trackAutoVerified: 'Verified automatically',
    trackPrintCancelled: 'Print Cancelled',
    trackPrintFailed: 'Printer Could Not Print',
    trackPrintHold: 'Waiting Before Printing',
    trackPrintDone: 'Printed Successfully!',
    trackPrintingNow: 'Printing on',
    trackHoldNote: 'Starts right after shopkeeper approval',
    trackSpoolNote: 'Sending directly to printer',
    trackCollectRefund: 'Collect Refund at Counter',
    trackCollectReady: 'Ready — Collect from Counter!',
    trackCollectWait: 'Collect from Counter After Print',
    showTicketNote: 'Show Ticket',
    purgedDoneNote: 'Privacy: Your file has been permanently deleted.',
    purgedPendingNote: 'Privacy: Your file will be deleted automatically after printing.',
    yourTokenLabel: 'Your Ticket Number',
    copyTokenBtn: 'Copy Number',
    counterDeskLabel: 'Pickup Spot',
    counterDeskName: 'Shop Print Counter',
    counterDeskSub: 'Tell this number to the shopkeeper',
    printAnotherBtn: 'Print Another File',
    footerBrand: 'Auto Prints',
    footerVerified: 'Verified Counter QR',
  },
  hi: {
    langName: 'हिंदी',
    openNow: 'दुकान खुली है',
    counterPaused: 'काउंटर रुका है',
    bwLabel: 'काला-सफ़ेद',
    colorLabel: 'रंगीन',
    perPage: '/पेज',
    autoDeleteBadge: 'प्रिंट के बाद फ़ाइल डिलीट',
    pausedBanner: 'प्रिंट काउंटर अभी रुका हुआ है। कृपया दुकानदार से बात करें।',
    noticePrefix: 'सूचना:',
    step1Label: '1. फ़ाइल / फोटो',
    step2Label: '2. चुनें और पे करें',
    step3Label: '3. प्रिंट लें',
    resumeBannerLabel: 'चुनी गई फ़ाइल:',
    resumeContinue: 'आगे बढ़ें',
    uploadingTitle: 'फ़ाइल तैयार हो रही है...',
    dropTitle: 'यहाँ फ़ाइल छोड़ें',
    uploadTitle: 'फ़ाइल चुनें या फोटो खींचें',
    uploadSubtitle: 'PDF, फोटो, आधार कार्ड, या कोई भी डॉक्यूमेंट सीधे फ़ोन से प्रिंट करें',
    upToLimit: '50MB तक',
    chooseFileBtn: 'फ़ोन से फ़ाइल / फोटो चुनें',
    scanCameraBtn: 'कैमरे से फोटो खींचें',
    privacyTitle: '100% सुरक्षित',
    privacyDesc: 'प्रिंट निकलते ही आपकी फ़ाइल अपने-आप डिलीट हो जाती है।',
    privacyTag: 'अपने-आप डिलीट',
    noWhatsappTitle: 'WhatsApp की ज़रूरत नहीं',
    noWhatsappDesc: 'दुकानदार का नंबर सेव करने या लाइन में रुकने की ज़रूरत नहीं।',
    noWhatsappTag: 'सीधा प्रिंट',
    studioTitle: 'फोटो और ID कार्ड सेटिंग',
    studioSubtitle: 'और फोटो जोड़ें, आधार/पासपोर्ट डिज़ाइन चुनें या साइज बदलें।',
    scanNextBtn: '+ अगला फोटो खींचें',
    addMoreBtn: '+ और फोटो जोड़ें',
    clearBtn: 'हटाएँ',
    pagesAddedLabel: 'जोड़े गए फोटो',
    chooseTypeLabel: 'प्रिंट का प्रकार चुनें',
    moreLayoutsToggle: 'और डिज़ाइन, साइज व फ़िल्टर',
    hideMoreLayoutsToggle: 'अतिरिक्त विकल्प छुपाएँ',
    resizeTitle: 'पेज पर फोटो का साइज',
    fitLabel: 'फोटो फिट:',
    fitWholeBtn: 'पूरी फोटो दिखाएँ',
    cropFillBtn: 'बॉक्स भरें',
    filterLabel: 'सफ़ाई फ़िल्टर:',
    filterOrig: 'असली',
    filterScanBw: 'साफ़ काला-सफ़ेद',
    filterCrispColor: 'चमकदार रंगीन',
    previewLabel: 'पेज कैसा दिखेगा',
    sheetWord: 'पेज',
    sheetsWord: 'पेज',
    ofWord: '/',
    prevBtn: '← पिछला',
    nextBtn: 'अगला →',
    buildingPdfBtn: 'प्रिंट तैयार हो रहा है...',
    createPdfBtn: 'ठीक है — आगे बढ़ें',
    pageWord: 'पेज',
    pagesWord: 'पेज',
    photoWord: 'फोटो',
    photosWord: 'फोटो',
    layouts: {
      single_full: { label: 'पूरा पेज (1 फोटो)', desc: '1 पेज पर 1 फोटो' },
      id_card_dual: { label: 'आधार / ID कार्ड', desc: 'आगे-पीछे 1 पेज पर' },
      passport_grid: { label: 'पासपोर्ट फोटो', desc: '1 पेज पर 8 छोटी फोटो' },
      collage_2up: { label: '1 पेज पर 2 फोटो', desc: 'ऊपर-नीचे 2 फोटो' },
      collage_2up_landscape: { label: 'आड़ा 2 पेज', desc: 'बगल-बगल 2 फोटो' },
      collage_4up: { label: '4 फोटो ग्रिड', desc: '1 पेज पर 4 फोटो' },
      collage_6up: { label: '6 फोटो ग्रिड', desc: '1 पेज पर 6 फोटो' },
      collage_9up: { label: '9 फोटो ग्रिड', desc: '1 पेज पर 9 फोटो' },
      stamp_grid: { label: '16 स्टाम्प फोटो', desc: '1 पेज पर 16 छोटी फोटो' },
    },
    editLayoutBtn: 'फोटो बदलें',
    changeFileBtn: 'बदलें',
    zoomBtn: 'बड़ा देखें',
    privacyFooterActive: 'प्राइवेसी सुरक्षित है',
    autoWipeTag: 'प्रिंट के बाद डिलीट',
    tonerPauseTitle: 'प्रिंटर में स्याही भरी जा रही है',
    tonerPauseDesc: 'लगभग 2 मिनट लगेंगे। अभी पेमेंट रुका हुआ है।',
    resumesSoon: '~2 मिनट में चालू',
    sec1Color: '1. काला-सफ़ेद या रंगीन?',
    bwNormalDesc: 'साधारण काला-सफ़ेद प्रिंट',
    colorPrintTitle: 'रंगीन प्रिंट',
    colorDesc: 'रंगीन फोटो / डॉक्यूमेंट',
    colorRefilling: 'स्याही भर रही (~5m)',
    colorEmptyNote: 'रंगीन स्याही खत्म है। अभी सिर्फ़ काला-सफ़ेद प्रिंट उपलब्ध है।',
    sec2Sides: '2. एक तरफ़ या दोनों तरफ़?',
    bothSides: 'दोनों तरफ़',
    bothSidesDesc: 'आगे-पीछे (पेज कम लगेंगे)',
    oneSide: 'सिर्फ़ एक तरफ़',
    oneSideDesc: 'सिर्फ़ सामने की तरफ़',
    sheetsCountWord: 'पेज लगेंगे',
    sheetCountWord: 'पेज लगेगा',
    sec3Copies: '3. कितनी कॉपी चाहिए?',
    copyWord: 'कॉपी',
    copiesWord: 'कॉपी',
    moreOptionsBtn: 'और सेटिंग्स (पेज चुनें / साइज़ / घुमाएँ)',
    lessOptionsBtn: 'अतिरिक्त सेटिंग्स छुपाएँ',
    allPagesShort: 'सभी पेज',
    customPagesShort: 'चुने हुए पेज',
    perSheetShort: 'एक शीट पर',
    sec4Pages: 'कौन से पेज प्रिंट करने हैं?',
    allPagesBtn: 'सभी पेज',
    customRangeBtn: 'कुछ खास पेज चुनें',
    customPlaceholder: 'जैसे: 1-3, 5',
    firstNPages: 'शुरुआती',
    oddPages: 'विषम (1,3,5)',
    evenPages: 'सम (2,4,6)',
    sec5PerSheet: 'एक कागज़ पर कितने पेज',
    sheet1Label: '1 पेज',
    sheet1Sub: 'साधारण साइज',
    sheet2Label: '2 पेज',
    sheet2Sub: 'आधे-आधे पेज में',
    sheet4Label: '4 पेज',
    sheet4Sub: 'छोटे 4 हिस्से',
    sec6PaperSize: 'पेपर का साइज़',
    rateLabel: 'प्रिंट खर्च:',
    paperUsedLabel: 'कागज़ लगेंगे:',
    turnaroundLabel: 'लगने वाला समय:',
    turnaroundTime: '~1-2 मिनट',
    totalPayableLabel: 'कुल देने योग्य राशि:',
    bulkDiscountLabel: 'थोक छूट (Bulk Discount)',
    bulkOfferHint: 'थोक ऑफर:',
    duplexExtraShort: '+दोनों तरफ़',
    payOnlineTitle: 'पेमेंट कैसे करें?',
    payOnlinePrimary: 'ऑनलाइन पे करें (UPI)',
    verifyingPay: 'जाँच हो रही है...',
    directAppsLabel: 'या सीधे ऐप खोलें:',
    showQrBtn: 'UPI QR कोड दिखाएँ',
    orWord: 'या',
    payCashBtn: 'काउंटर पर नकद (Cash) दें',
    cashOnlyTitle: 'काउंटर पर नकद (Cash) दें',
    cashBadge: 'दुकानदार से बोलें',
    cashHint: 'नकद देने पर दुकानदार को पैसे दें और अपना टिकट नंबर बताएँ।',
    cashShort: 'नकद',
    payShort: 'पे करें',
    waitShort: 'रुकें...',
    totalShort: 'कुल:',
    ticketWord: 'टिकट:',
    scanPayTitle: 'किसी भी UPI ऐप से स्कैन करके पे करें',
    payToLabel: 'पेमेंट प्राप्तकर्ता:',
    copyBtn: 'कॉपी करें',
    copiedBtn: 'कॉपी हुआ',
    soundboxAutoHint: 'साउंडबॉक्स चालू है: ठीक यही राशि पे करें और प्रिंट अपने-आप शुरू होगा।',
    openGatewayBtn: 'पेमेंट पेज खोलें',
    openUpiAppBtn: 'UPI ऐप खोलें',
    saveQrBtn: 'QR सेव करें',
    utrWaitTitle: 'दुकानदार पेमेंट जाँच रहे हैं...',
    utrWaitDesc: 'काउंटर पर भेजा गया है। हाँ करते ही प्रिंट अपने-आप निकलेगा।',
    checkPaidBtn: 'मैंने पेमेंट कर दिया — जाँचें',
    checkingBtn: 'जाँच रहा है...',
    utrAskDirect: 'पेमेंट करने के बाद अपने ऐप में दिखने वाला 12-अंक का UTR / Ref नंबर लिखें:',
    utrAskManual: 'या 12-अंक का UTR / Ref नंबर डालें:',
    utrExample: '12 अंक डालें (जैसे 412345678901)',
    utrSubmitBtn: 'जमा करें और प्रिंट लें',
    utrCantFindHint: '12 अंक नहीं मिल रहे? इसे बंद करें और "काउंटर पर नकद (Cash) दें" दबाएँ।',
    statusCancelledBadge: 'रद्द और रिफंड',
    statusFailedBadge: 'प्रिंटर में दिक्कत — दुकानदार से पूछें',
    statusDeclinedBadge: 'मंजूरी नहीं मिली — फिर प्रयास करें',
    statusWaitBadge: 'दुकानदार की मंज़ूरी का इंतज़ार',
    statusCashWaitBadge: 'काउंटर पर कैश दें',
    statusCashPaidBadge: 'कैश मंज़ूर',
    statusUpiPaidBadge: 'UPI से भुगतान पूरा',
    headingCancelled: 'ऑर्डर रद्द हो गया',
    headingFailed: 'प्रिंटर की जाँच ज़रूरी है — दुकानदार से बोलें',
    headingDeclined: 'पेमेंट कन्फर्म नहीं हो पाया',
    headingCashWait: 'प्रिंट शुरू करने के लिए काउंटर पर कैश दें',
    headingUpiWait: 'दुकानदार के कन्फर्म करने का इंतज़ार है',
    headingComplete: 'प्रिंट तैयार है — काउंटर से लें!',
    headingPrinting: 'आपका डॉक्यूमेंट प्रिंट हो रहा है...',
    subCancelled: 'दुकानदार द्वारा ऑर्डर रद्द किया गया।',
    subFailed: 'कृपया अपना टिकट नंबर दुकानदार को दिखाएँ।',
    subCashWait: 'कृपया दुकानदार को कैश दें और नीचे दिया टिकट नंबर बताएँ।',
    subUpiWait: 'दुकानदार स्क्रीन पर "Approve" दबाते ही प्रिंट निकलना शुरू हो जाएगा।',
    subPrinting: 'आपकी फ़ाइल सीधे प्रिंटर पर भेज दी गई है।',
    chooseAgainBtn: 'UPI या कैश फिर से चुनें',
    trackUploaded: 'फ़ाइल तैयार',
    trackUploadedSub: 'फ़ाइल सुरक्षित अपलोड हुई',
    trackPaidCashWait: 'कैश पेमेंट बाकी है',
    trackPaidUpiWait: 'पेमेंट की जाँच जारी',
    trackPaidCashDone: 'कैश मिल गया',
    trackPaidUpiDone: 'पेमेंट पूरा हुआ',
    trackPaidDeclined: 'पेमेंट मंज़ूर नहीं हुआ',
    trackDeclinedSub: 'वापस जाकर दोबारा UPI करें या कैश चुनें',
    trackWaitOperator: 'दुकानदार अभी मंज़ूर करेंगे',
    trackConfirmed: 'दुकानदार ने कन्फर्म किया',
    trackAutoVerified: 'अपने-आप जाँच पूरी',
    trackPrintCancelled: 'प्रिंट रद्द',
    trackPrintFailed: 'प्रिंट नहीं हो सका',
    trackPrintHold: 'मंज़ूरी के बाद प्रिंट होगा',
    trackPrintDone: 'सफलतापूर्वक प्रिंट हो गया!',
    trackPrintingNow: 'प्रिंट हो रहा है:',
    trackHoldNote: 'दुकानदार के हाँ करते ही प्रिंट निकलेगा',
    trackSpoolNote: 'सीधे प्रिंटर को भेजा जा रहा है',
    trackCollectRefund: 'काउंटर से रिफंड लें',
    trackCollectReady: 'प्रिंट निकल गया — काउंटर से उठाएँ!',
    trackCollectWait: 'प्रिंट निकलने के बाद काउंटर से लें',
    showTicketNote: 'टिकट दिखाएँ:',
    purgedDoneNote: 'प्राइवेसी: आपकी फ़ाइल हमेशा के लिए डिलीट हो चुकी है।',
    purgedPendingNote: 'प्राइवेसी: प्रिंट निकलने के बाद फ़ाइल अपने-आप डिलीट हो जाएगी।',
    yourTokenLabel: 'आपका टिकट नंबर',
    copyTokenBtn: 'नंबर कॉपी करें',
    counterDeskLabel: 'कहाँ से लें',
    counterDeskName: 'दुकान का प्रिंट काउंटर',
    counterDeskSub: 'यह नंबर दुकानदार को दिखाएँ',
    printAnotherBtn: 'एक और डॉक्यूमेंट प्रिंट करें',
    footerBrand: 'Auto Prints',
    footerVerified: 'सुरक्षित काउंटर QR',
  },
};
