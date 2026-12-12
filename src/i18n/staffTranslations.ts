// Complete Staff Management translations for all 9 supported languages (en, ta, hi, te, kn, ml, ar, fr, es)

export type StaffLangCode = 'en' | 'ta' | 'hi' | 'te' | 'kn' | 'ml' | 'ar' | 'fr' | 'es';

type Dict = Record<string, string>;

const RAW: Record<string, Record<StaffLangCode, string>> = {
  // Common UI & table chrome
  staff_showing: { en: 'Showing', ta: 'காட்டுகிறது', hi: 'दिखा रहा है', te: 'చూపిస్తోంది', kn: 'ತೋರಿಸುತ್ತಿದೆ', ml: 'കാണിക്കുന്നു', ar: 'عرض', fr: 'Affichage', es: 'Mostrando' },
  staff_of: { en: 'of', ta: 'இல்', hi: 'में से', te: 'లో', kn: 'ರಲ್ಲಿ', ml: 'ൽ', ar: 'من', fr: 'sur', es: 'de' },
  staff_rows_per_page: { en: 'Rows per page:', ta: 'பக்கத்திற்கு வரிசைகள்:', hi: 'प्रति पृष्ठ पंक्तियाँ:', te: 'పేజీకి వరుసలు:', kn: 'ಪುಟಕ್ಕೆ ಸಾಲುಗಳು:', ml: 'പേജിൽ വരികൾ:', ar: 'صفوف لكل صفحة:', fr: 'Lignes par page :', es: 'Filas por página:' },
  staff_print: { en: 'Print', ta: 'அச்சிடு', hi: 'प्रिंट', te: 'ప్రింట్', kn: 'ಪ್ರಿಂಟ್', ml: 'പ്രിന്റ്', ar: 'طباعة', fr: 'Imprimer', es: 'Imprimir' },
  staff_all: { en: 'All', ta: 'அனைத்தும்', hi: 'सभी', te: 'అన్నీ', kn: 'ಎಲ್ಲಾ', ml: 'എല്ലാം', ar: 'الكل', fr: 'Tous', es: 'Todos' },
  staff_delete: { en: 'Delete', ta: 'நீக்கு', hi: 'हटाएँ', te: 'తొలగించు', kn: 'ಅಳಿಸಿ', ml: 'ഇല്ലാതാക്കുക', ar: 'حذف', fr: 'Supprimer', es: 'Eliminar' },
  staff_save: { en: 'Save', ta: 'சேமி', hi: 'सहेजें', te: 'సేవ్', kn: 'ಉಳಿಸಿ', ml: 'സേവ്', ar: 'حفظ', fr: 'Enregistrer', es: 'Guardar' },
  staff_info: { en: 'Info', ta: 'விவரம்', hi: 'जानकारी', te: 'వివరాలు', kn: 'ಮಾಹಿತಿ', ml: 'വിവരം', ar: 'معلومات', fr: 'Infos', es: 'Info' },
  staff_hide: { en: 'Hide', ta: 'மறை', hi: 'छिपाएँ', te: 'దాచు', kn: 'ಮರೆಮಾಡಿ', ml: 'മറയ്ക്കുക', ar: 'إخفاء', fr: 'Masquer', es: 'Ocultar' },
  staff_refresh: { en: 'Refresh', ta: 'புதுப்பி', hi: 'रिफ्रेश', te: 'రిఫ్రెష్', kn: 'ರಿಫ್ರೆಶ್', ml: 'പുതുക്കുക', ar: 'تحديث', fr: 'Actualiser', es: 'Actualizar' },
  staff_upload: { en: 'Upload', ta: 'பதிவேற்று', hi: 'अपलोड', te: 'అప్‌లోడ్', kn: 'ಅಪ್‌ಲೋಡ್', ml: 'അപ്‌ലോഡ്', ar: 'رفع', fr: 'Téléverser', es: 'Subir' },
  staff_replace: { en: 'Replace', ta: 'மாற்று', hi: 'बदलें', te: 'మార్చు', kn: 'ಬದಲಿಸಿ', ml: 'മാറ്റുക', ar: 'استبدال', fr: 'Remplacer', es: 'Reemplazar' },
  staff_download: { en: 'Download', ta: 'பதிவிறக்கு', hi: 'डाउनलोड', te: 'డౌన్‌లోడ్', kn: 'ಡೌನ್‌ಲೋಡ್', ml: 'ഡൗൺലോഡ്', ar: 'تنزيل', fr: 'Télécharger', es: 'Descargar' },
  staff_yes: { en: 'Yes', ta: 'ஆம்', hi: 'हाँ', te: 'అవును', kn: 'ಹೌದು', ml: 'അതെ', ar: 'نعم', fr: 'Oui', es: 'Sí' },
  staff_no: { en: 'No', ta: 'இல்லை', hi: 'नहीं', te: 'కాదు', kn: 'ಇಲ್ಲ', ml: 'ഇല്ല', ar: 'لا', fr: 'Non', es: 'No' },
  staff_none: { en: 'None', ta: 'எதுவுமில்லை', hi: 'कोई नहीं', te: 'ఏదీ లేదు', kn: 'ಯಾವುದೂ ಇಲ್ಲ', ml: 'ഒന്നുമില്ല', ar: 'لا شيء', fr: 'Aucun', es: 'Ninguno' },
  staff_unassigned: { en: 'Unassigned', ta: 'ஒதுக்கப்படாதது', hi: 'असाइन नहीं', te: 'కేటాయించబడలేదు', kn: 'ನಿಯೋಜಿಸಿಲ್ಲ', ml: 'നിയോഗിച്ചിട്ടില്ല', ar: 'غير معيّن', fr: 'Non assigné', es: 'Sin asignar' },
  staff_not_added: { en: 'Not added', ta: 'சேர்க்கப்படவில்லை', hi: 'जोड़ा नहीं गया', te: 'జోడించలేదు', kn: 'ಸೇರಿಸಿಲ್ಲ', ml: 'ചേർത്തിട്ടില്ല', ar: 'غير مضاف', fr: 'Non ajouté', es: 'No añadido' },
  staff_not_assigned: { en: 'Not assigned', ta: 'ஒதுக்கப்படவில்லை', hi: 'असाइन नहीं', te: 'కేటాయించలేదు', kn: 'ನಿಯೋಜಿಸಿಲ್ಲ', ml: 'നിയോഗിച്ചിട്ടില്ല', ar: 'غير معين', fr: 'Non attribué', es: 'Sin asignar' },

  // Shared table headers
  staff_col_employee: { en: 'Employee', ta: 'ஊழியர்', hi: 'कर्मचारी', te: 'ఉద్యోగి', kn: 'ಉದ್ಯೋಗಿ', ml: 'ജീവനക്കാരൻ', ar: 'الموظف', fr: 'Employé', es: 'Empleado' },
  staff_col_branch: { en: 'Branch', ta: 'கிளை', hi: 'शाखा', te: 'శాఖ', kn: 'ಶಾಖೆ', ml: 'ശാഖ', ar: 'الفرع', fr: 'Agence', es: 'Sucursal' },
  staff_col_designation: { en: 'Designation', ta: 'பதவி', hi: 'पदनाम', te: 'హోదా', kn: 'ಹುದ್ದೆ', ml: 'തസ്തിക', ar: 'المسمى الوظيفي', fr: 'Poste', es: 'Cargo' },
  staff_col_department: { en: 'Department', ta: 'துறை', hi: 'विभाग', te: 'విభాగం', kn: 'ವಿಭಾಗ', ml: 'വിഭാഗം', ar: 'القسم', fr: 'Service', es: 'Departamento' },
  staff_col_salary_type: { en: 'Salary & Type', ta: 'சம்பளம் & வகை', hi: 'वेतन व प्रकार', te: 'జీతం & రకం', kn: 'ವೇತನ & ವಿಧ', ml: 'ശമ്പളവും തരവും', ar: 'الراتب والنوع', fr: 'Salaire & Type', es: 'Salario y Tipo' },
  staff_col_status: { en: 'Status', ta: 'நிலை', hi: 'स्थिति', te: 'స్థితి', kn: 'ಸ್ಥಿತಿ', ml: 'നില', ar: 'الحالة', fr: 'Statut', es: 'Estado' },
  staff_col_action: { en: 'Action', ta: 'செயல்', hi: 'कार्रवाई', te: 'చర్య', kn: 'ಕ್ರಿಯೆ', ml: 'നടപടി', ar: 'إجراء', fr: 'Action', es: 'Acción' },
  staff_col_checkin: { en: 'Check-in', ta: 'வருகை நேரம்', hi: 'चेक-इन', te: 'చెక్-ఇన్', kn: 'ಚೆಕ್-ಇನ್', ml: 'ചെക്ക്-ഇൻ', ar: 'تسجيل الدخول', fr: 'Arrivée', es: 'Entrada' },
  staff_col_today: { en: 'Today', ta: 'இன்று', hi: 'आज', te: 'నేడు', kn: 'ಇಂದು', ml: 'ഇന്ന്', ar: 'اليوم', fr: "Aujourd'hui", es: 'Hoy' },
  staff_col_role: { en: 'Role', ta: 'பங்கு', hi: 'भूमिका', te: 'పాత్ర', kn: 'ಪಾತ್ರ', ml: 'റോൾ', ar: 'الدور', fr: 'Rôle', es: 'Rol' },
  staff_col_dept_role: { en: 'Dept / Role', ta: 'துறை / பங்கு', hi: 'विभाग / भूमिका', te: 'విభాగం / పాత్ర', kn: 'ವಿಭಾಗ / ಪಾತ್ರ', ml: 'വിഭാഗം / റോൾ', ar: 'القسم / الدور', fr: 'Service / Rôle', es: 'Depto / Rol' },
  staff_col_details: { en: 'Details', ta: 'விவரங்கள்', hi: 'विवरण', te: 'వివరాలు', kn: 'ವಿವರಗಳು', ml: 'വിശദാംശങ്ങൾ', ar: 'التفاصيل', fr: 'Détails', es: 'Detalles' },

  // Status labels
  staff_status_active: { en: 'Active', ta: 'செயலில்', hi: 'सक्रिय', te: 'యాక్టివ్', kn: 'ಸಕ್ರಿಯ', ml: 'സജീവം', ar: 'نشط', fr: 'Actif', es: 'Activo' },
  staff_status_probation: { en: 'Probation', ta: 'பயிற்சி காலம்', hi: 'परिवीक्षा', te: 'ప్రొబేషన్', kn: 'ಪ್ರೊಬೇಷನ್', ml: 'പ്രൊബേഷൻ', ar: 'تحت التجربة', fr: 'Essai', es: 'Prueba' },
  staff_status_on_leave: { en: 'On Leave', ta: 'விடுப்பில்', hi: 'अवकाश पर', te: 'సెలవులో', kn: 'ರಜೆಯಲ್ಲಿದ್ದಾರೆ', ml: 'അവധിയിൽ', ar: 'في إجازة', fr: 'En congé', es: 'De baja' },
  staff_status_inactive: { en: 'Inactive', ta: 'செயலில் இல்லை', hi: 'निष्क्रिय', te: 'నిష్క్రియం', kn: 'ನಿಷ್ಕ್ರಿಯ', ml: 'നിഷ്ക്രിയം', ar: 'غير نشط', fr: 'Inactif', es: 'Inactivo' },

  // Staff Dashboard
  staff_total_staff: { en: 'Total Staff', ta: 'மொத்த பணியாளர்கள்', hi: 'कुल स्टाफ', te: 'మొత్తం సిబ్బంది', kn: 'ಒಟ್ಟು ಸಿಬ್ಬಂದಿ', ml: 'ആകെ ജീവനക്കാർ', ar: 'إجمالي الموظفين', fr: 'Effectif total', es: 'Personal total' },
  staff_present_today: { en: 'Present Today', ta: 'இன்று வந்தவர்கள்', hi: 'आज उपस्थित', te: 'నేడు హాజరు', kn: 'ಇಂದು ಹಾಜರು', ml: 'ഇന്ന് ഹാജർ', ar: 'الحاضرون اليوم', fr: "Présents aujourd'hui", es: 'Presentes hoy' },
  staff_absent_today: { en: 'Absent Today', ta: 'இன்று வராதவர்கள்', hi: 'आज अनुपस्थित', te: 'నేడు గైర్హాజరు', kn: 'ಇಂದು ಗೈರು', ml: 'ഇന്ന് ഹാജരില്ല', ar: 'الغائبون اليوم', fr: "Absents aujourd'hui", es: 'Ausentes hoy' },
  staff_on_leave: { en: 'On Leave', ta: 'விடுப்பில்', hi: 'अवकाश पर', te: 'సెలవులో', kn: 'ರಜೆಯಲ್ಲಿ', ml: 'അവധിയിൽ', ar: 'في إجازة', fr: 'En congé', es: 'De baja' },
  staff_attendance: { en: 'Attendance', ta: 'வருகை', hi: 'उपस्थिति', te: 'హాజరు', kn: 'ಹಾಜರಾತಿ', ml: 'ഹാജർ', ar: 'الحضور', fr: 'Assiduité', es: 'Asistencia' },
  staff_rate: { en: 'Rate', ta: 'விகிதம்', hi: 'दर', te: 'రేటు', kn: 'ದರ', ml: 'നിരക്ക്', ar: 'المعدل', fr: 'Taux', es: 'Tasa' },
  staff_dept_summary: { en: 'Department-wise summary', ta: 'துறை வாரியான சுருக்கம்', hi: 'विभाग-वार सारांश', te: 'విభాగాల వారీ సారాంశం', kn: 'ವಿಭಾಗವಾರು ಸಾರಾಂಶ', ml: 'വിഭാഗം തിരിച്ചുള്ള സംഗ്രഹം', ar: 'ملخص حسب القسم', fr: 'Résumé par service', es: 'Resumen por departamento' },
  staff_branch_summary: { en: 'Branch-wise summary', ta: 'கிளை வாரியான சுருக்கம்', hi: 'शाखा-वार सारांश', te: 'శాఖల వారీ సారాంశం', kn: 'ಶಾಖಾವಾರು ಸಾರಾಂಶ', ml: 'ശാഖ തിരിച്ചുള്ള സംഗ്രഹം', ar: 'ملخص حسب الفرع', fr: 'Résumé par agence', es: 'Resumen por sucursal' },
  staff_team_directory: { en: 'Team directory', ta: 'குழு பட்டியல்', hi: 'टीम निर्देशिका', te: 'టీమ్ డైరెక్టరీ', kn: 'ತಂಡದ ಡೈರೆಕ್ಟರಿ', ml: 'ടീം ഡയറക്ടറി', ar: 'دليل الفريق', fr: "Répertoire de l'équipe", es: 'Directorio del equipo' },
  staff_present_of_total: { en: '{present} of {total} present', ta: '{total} இல் {present} வந்தனர்', hi: '{total} में से {present} उपस्थित', te: '{total} లో {present} హాజరు', kn: '{total} ರಲ್ಲಿ {present} ಹಾಜರು', ml: '{total} ൽ {present} ഹാജർ', ar: '{present} من {total} حاضر', fr: '{present} sur {total} présents', es: '{present} de {total} presentes' },

  // Employees Page
  staff_registered_team: { en: 'Registered team', ta: 'பதிவு செய்யப்பட்ட குழு', hi: 'पंजीकृत टीम', te: 'నమోదైన బృందం', kn: 'ನೋಂದಾಯಿತ ತಂಡ', ml: 'രജിസ്റ്റർ ചെയ്ത ടീം', ar: 'الفريق المسجل', fr: 'Équipe enregistrée', es: 'Equipo registrado' },
  staff_active_employment: { en: 'Active employment', ta: 'செயலில் உள்ள பணி', hi: 'सक्रिय रोजगार', te: 'క్రియాశీల ఉద్యోగం', kn: 'ಸಕ್ರಿಯ ಉದ್ಯೋಗ', ml: 'സജീവ ജോലി', ar: 'عمل نشط', fr: 'Emploi actif', es: 'Empleo activo' },
  staff_pending_confirm: { en: 'Pending confirmation', ta: 'உறுதிப்படுத்தல் நிலுவையில்', hi: 'पुष्टि लंबित', te: 'నిర్ధారణ పెండింగ్', kn: 'ದೃಢೀಕರಣ ಬಾಕಿ', ml: 'സ്ഥിരീകരണം ബാക്കി', ar: 'بانتظار التأكيد', fr: 'Confirmation en attente', es: 'Confirmación pendiente' },
  staff_not_active_sub: { en: 'Not currently active', ta: 'தற்போது செயலில் இல்லை', hi: 'वर्तमान में सक्रिय नहीं', te: 'ప్రస్తుతం యాక్టివ్‌లో లేరు', kn: 'ಪ್ರಸ್ತುತ ಸಕ್ರಿಯವಾಗಿಲ್ಲ', ml: 'നിലവിൽ സജീവമല്ല', ar: 'غير نشط حالياً', fr: 'Actuellement inactif', es: 'Inactivo actualmente' },
  staff_all_branches: { en: 'All branches', ta: 'அனைத்து கிளைகள்', hi: 'सभी शाखाएँ', te: 'అన్ని శాఖలు', kn: 'ಎಲ್ಲಾ ಶಾಖೆಗಳು', ml: 'എല്ലാ ശാഖകളും', ar: 'جميع الفروع', fr: 'Toutes les agences', es: 'Todas las sucursales' },
  staff_all_salary_types: { en: 'All salary types', ta: 'அனைத்து சம்பள வகைகள்', hi: 'सभी वेतन प्रकार', te: 'అన్ని జీతం రకాలు', kn: 'ಎಲ್ಲಾ ವೇತನ ವಿಧಗಳು', ml: 'എല്ലാ ശമ്പള തരങ്ങളും', ar: 'جميع أنواع الرواتب', fr: 'Tous les types de salaire', es: 'Todos los tipos de salario' },
  staff_ph_search_emp: { en: 'Name, ID, or phone...', ta: 'பெயர், ஐடி அல்லது எண்...', hi: 'नाम, आईडी या फ़ोन...', te: 'పేరు, ఐడి లేదా ఫోన్...', kn: 'ಹೆಸರು, ಐಡಿ ಅಥವಾ ಫೋನ್...', ml: 'പേര്, ഐഡി അല്ലെങ്കിൽ ഫോൺ...', ar: 'الاسم أو الرقم أو الهاتف...', fr: 'Nom, ID ou téléphone...', es: 'Nombre, ID o teléfono...' },
  staff_no_employees: { en: 'No employees found.', ta: 'ஊழியர்கள் இல்லை.', hi: 'कोई कर्मचारी नहीं मिला।', te: 'ఉద్యోగులు కనుగొనబడలేదు.', kn: 'ಯಾವುದೇ ಉದ್ಯೋಗಿಗಳು ಕಂಡುಬಂದಿಲ್ಲ.', ml: 'ജീവനക്കാരെ കണ്ടെത്തിയില്ല.', ar: 'لم يتم العثور على موظفين.', fr: 'Aucun employé trouvé.', es: 'No se encontraron empleados.' },

  // Documents Page
  staff_doc_uploaded: { en: 'Files uploaded', ta: 'பதிவேற்றிய கோப்புகள்', hi: 'अपलोड की गई फ़ाइलें', te: 'అప్‌లోడ్ చేసిన ఫైళ్లు', kn: 'ಅಪ್‌ಲೋಡ್ ಮಾಡಿದ ಫೈಲ್‌ಗಳು', ml: 'അപ്‌ലോഡ് ചെയ്ത ഫയലുകൾ', ar: 'الملفات المرفوعة', fr: 'Fichiers téléversés', es: 'Archivos subidos' },
  staff_doc_record_only: { en: 'Record only', ta: 'பதிவு மட்டும்', hi: 'केवल रिकॉर्ड', te: 'రికార్డు మాత్రమే', kn: 'ದಾಖಲೆ ಮಾತ್ರ', ml: 'രേഖ മാത്രം', ar: 'سجل فقط', fr: 'Enregistrement seul', es: 'Solo registro' },
  staff_doc_file_name_only: { en: 'File name only', ta: 'கோப்பு பெயர் மட்டும்', hi: 'केवल फ़ाइल नाम', te: 'ఫైల్ పేరు మాత్రమే', kn: 'ಫೈಲ್ ಹೆಸರು ಮಾತ್ರ', ml: 'ഫയൽ പേര് മാത്രം', ar: 'اسم الملف فقط', fr: 'Nom du fichier seul', es: 'Solo nombre de archivo' },
  staff_doc_missing_req: { en: 'Missing required', ta: 'தேவையானவை இல்லை', hi: 'आवश्यक अनुपलब्ध', te: 'అవసరమైనవి లేవు', kn: 'ಅಗತ್ಯವಿರುವವು ಕಾಣೆಯಾಗಿವೆ', ml: 'ആവശ്യമായവ ഇല്ല', ar: 'مستندات مطلوبة مفقودة', fr: 'Requis manquants', es: 'Faltan requeridos' },
  staff_doc_exp_count: { en: 'Expiring / expired', ta: 'காலாவதியாகும் / ஆனவை', hi: 'समाप्ति के निकट / समाप्त', te: 'గడువు ముగిసే / ముగిసినవి', kn: 'ಅವಧಿ ಮುಗಿಯುವ / ಮುಗಿದವು', ml: 'കാലഹരണപ്പെടുന്നവ', ar: 'قريب الانتهاء / منتهي', fr: 'Expire bientôt / expiré', es: 'Por vencer / vencidos' },
  staff_doc_all: { en: 'All documents', ta: 'அனைத்து ஆவணங்கள்', hi: 'सभी दस्तावेज़', te: 'అన్ని పత్రాలు', kn: 'ಎಲ್ಲಾ ದಾಖಲೆಗಳು', ml: 'എല്ലാ രേഖകളും', ar: 'جميع المستندات', fr: 'Tous les documents', es: 'Todos los documentos' },
  staff_all_depts: { en: 'All departments', ta: 'அனைத்து துறைகள்', hi: 'सभी विभाग', te: 'అన్ని విభాగాలు', kn: 'ಎಲ್ಲಾ ವಿಭಾಗಗಳು', ml: 'എല്ലാ വിഭാഗങ്ങളും', ar: 'جميع الأقسام', fr: 'Tous les services', es: 'Todos los departamentos' },
  staff_ph_search_doc: { en: 'Name, ID, document or file...', ta: 'பெயர், ஐடி, ஆவணம்...', hi: 'नाम, आईडी, दस्तावेज़ या फ़ाइल...', te: 'పేరు, ఐడి, పత్రం లేదా ఫైల్...', kn: 'ಹೆಸರು, ಐಡಿ, ದಾಖಲೆ...', ml: 'പേര്, ഐഡി, രേഖ...', ar: 'الاسم أو المستند أو الملف...', fr: 'Nom, ID, document ou fichier...', es: 'Nombre, ID, documento o archivo...' },
  staff_doc_note: { en: 'Files up to 800 KB, saved locally in this browser.', ta: '800 KB வரையிலான கோப்புகள் இந்த உலாவியில் சேமிக்கப்படும்.', hi: '800 KB तक की फ़ाइलें इस ब्राउज़र में सहेजी जाती हैं।', te: '800 KB వరకు ఫైళ్లు ఈ బ్రౌజర్‌లో సేవ్ అవుతాయి.', kn: '800 KB ವರೆಗಿನ ಫೈಲ್‌ಗಳು ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಉಳಿಸಲ್ಪಡುತ್ತವೆ.', ml: '800 KB വരെയുള്ള ഫയലുകൾ ഈ ബ്രൗസറിൽ സേവ് ചെയ്യുന്നു.', ar: 'يتم حفظ الملفات حتى 800 كيلوبايت محلياً في المتصفح.', fr: 'Fichiers jusqu’à 800 Ko, enregistrés localement.', es: 'Archivos de hasta 800 KB guardados localmente.' },
  staff_emp_docs: { en: 'Employee Documents', ta: 'ஊழியர் ஆவணங்கள்', hi: 'कर्मचारी दस्तावेज़', te: 'ఉద్యోగి పత్రాలు', kn: 'ಉದ್ಯೋಗಿ ದಾಖಲೆಗಳು', ml: 'ജീവനക്കാരുടെ രേഖകൾ', ar: 'مستندات الموظفين', fr: 'Documents des employés', es: 'Documentos de empleados' },
  staff_no_docs: { en: 'No documents found.', ta: 'ஆவணங்கள் இல்லை.', hi: 'कोई दस्तावेज़ नहीं मिला।', te: 'పత్రాలు కనుగొనబడలేదు.', kn: 'ದಾಖಲೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ.', ml: 'രേഖകളൊന്നും കണ്ടെത്തിയില്ല.', ar: 'لم يتم العثور على مستندات.', fr: 'Aucun document trouvé.', es: 'No se encontraron documentos.' },
  staff_col_document: { en: 'Document', ta: 'ஆவணம்', hi: 'दस्तावेज़', te: 'పత్రం', kn: 'ದಾಖಲೆ', ml: 'രേഖ', ar: 'المستند', fr: 'Document', es: 'Documento' },
  staff_col_filename: { en: 'File name', ta: 'கோப்பு பெயர்', hi: 'फ़ाइल नाम', te: 'ఫైల్ పేరు', kn: 'ಫೈಲ್ ಹೆಸರು', ml: 'ഫയൽ പേര്', ar: 'اسم الملف', fr: 'Nom du fichier', es: 'Nombre del archivo' },
  staff_col_expiry: { en: 'Expiry date', ta: 'காலாவதி தேதி', hi: 'समाप्ति तिथि', te: 'గడువు తేదీ', kn: 'ಮುಕ್ತಾಯ ದಿನಾಂಕ', ml: 'കാലാവധി തീയതി', ar: 'تاريخ الانتهاء', fr: "Date d'expiration", es: 'Fecha de vencimiento' },
  staff_st_uploaded: { en: 'Uploaded', ta: 'பதிவேற்றப்பட்டது', hi: 'अपलोड किया गया', te: 'అప్‌లోడ్ చేయబడింది', kn: 'ಅಪ್‌ಲೋಡ್ ಆಗಿದೆ', ml: 'അപ്‌ലോഡ് ചെയ്തു', ar: 'تم الرفع', fr: 'Téléversé', es: 'Subido' },
  staff_st_record_only: { en: 'Record only', ta: 'பதிவு மட்டும்', hi: 'केवल रिकॉर्ड', te: 'రికార్డు మాత్రమే', kn: 'ದಾಖಲೆ ಮಾತ್ರ', ml: 'രേഖ മാത്രം', ar: 'سجل فقط', fr: 'Enregistrement', es: 'Solo registro' },
  staff_st_missing: { en: 'Missing', ta: 'இல்லை', hi: 'अनुपलब्ध', te: 'లేదు', kn: 'ಕಾಣೆಯಾಗಿದೆ', ml: 'ഇല്ല', ar: 'مفقود', fr: 'Manquant', es: 'Faltante' },
  staff_st_expiring: { en: 'Expiring soon', ta: 'விரைவில் காலாவதி', hi: 'जल्द समाप्त', te: 'త్వరలో గడువు ముగుస్తుంది', kn: 'ಶೀಘ್ರದಲ್ಲೇ ಮುಕ್ತಾಯ', ml: 'ഉടൻ കാലഹരണപ്പെടും', ar: 'ينتهي قريباً', fr: 'Expire bientôt', es: 'Por vencer' },
  staff_st_expired: { en: 'Expired', ta: 'காலாவதியானது', hi: 'समाप्त', te: 'గడువు ముగిసింది', kn: 'ಅವಧಿ ಮುಗಿದಿದೆ', ml: 'കാലഹരണപ്പെട്ടു', ar: 'منتهي الصلاحية', fr: 'Expiré', es: 'Vencido' },

  // Organization Page
  staff_org_depts: { en: 'Departments', ta: 'துறைகள்', hi: 'विभाग', te: 'విభాగాలు', kn: 'ವಿಭಾಗಗಳು', ml: 'വിഭാഗങ്ങൾ', ar: 'الأقسام', fr: 'Services', es: 'Departamentos' },
  staff_org_roles: { en: 'Roles', ta: 'பதவிகள்', hi: 'भूमिकाएँ', te: 'పాత్రలు', kn: 'ಪಾತ್ರಗಳು', ml: 'റോളുകൾ', ar: 'الأدوار', fr: 'Rôles', es: 'Roles' },
  staff_org_branches: { en: 'Branches', ta: 'கிளைகள்', hi: 'शाखाएँ', te: 'శాఖలు', kn: 'ಶಾಖೆಗಳು', ml: 'ശാഖകൾ', ar: 'الفروع', fr: 'Agences', es: 'Sucursales' },
  staff_org_add_dept: { en: '+ Add department', ta: '+ துறை சேர்', hi: '+ विभाग जोड़ें', te: '+ విభాగం జోడించండి', kn: '+ ವಿಭಾಗ ಸೇರಿಸಿ', ml: '+ വിഭാഗം ചേർക്കുക', ar: '+ إضافة قسم', fr: '+ Ajouter un service', es: '+ Añadir departamento' },
  staff_org_add_role: { en: '+ Add role', ta: '+ பதவி சேர்', hi: '+ भूमिका जोड़ें', te: '+ పాత్ర జోడించండి', kn: '+ ಪಾತ್ರ ಸೇರಿಸಿ', ml: '+ റോൾ ചേർക്കുക', ar: '+ إضافة دور', fr: '+ Ajouter un rôle', es: '+ Añadir rol' },
  staff_org_add_branch: { en: '+ Add branch', ta: '+ கிளை சேர்', hi: '+ शाखा जोड़ें', te: '+ శాఖ జోడించండి', kn: '+ ಶಾಖೆ ಸೇರಿಸಿ', ml: '+ ശാഖ ചേർക്കുക', ar: '+ إضافة فرع', fr: '+ Ajouter une agence', es: '+ Añadir sucursal' },
  staff_employees_lbl: { en: 'Employees', ta: 'ஊழியர்கள்', hi: 'कर्मचारी', te: 'ఉద్యోగులు', kn: 'ಉದ್ಯೋಗಿಗಳು', ml: 'ജീവനക്കാർ', ar: 'الموظفون', fr: 'Employés', es: 'Empleados' },
  staff_absent_leave: { en: 'Absent / leave', ta: 'வராதவர் / விடுப்பு', hi: 'अनुपस्थित / अवकाश', te: 'గైర్హాజరు / సెలవు', kn: 'ಗೈರು / ರಜೆ', ml: 'അവധി / ഹാജരില്ല', ar: 'غائب / إجازة', fr: 'Absents / congés', es: 'Ausentes / baja' },
  staff_est_payroll: { en: 'Est. payroll / month', ta: 'மதிப்பிடப்பட்ட மாத சம்பளம்', hi: 'अनुमानित मासिक वेतन', te: 'అంచనా నెలవారీ జీతం', kn: 'ಅಂದಾಜು ಮಾಸಿಕ ವೇತನ', ml: 'പ്രതിമാസ ശമ്പള ചെലവ്', ar: 'الرواتب التقديرية / شهر', fr: 'Masse salariale / mois', es: 'Nómina est. / mes' },
  staff_members: { en: 'Members', ta: 'உறுப்பினர்கள்', hi: 'सदस्य', te: 'సభ్యులు', kn: 'ಸದಸ್ಯರು', ml: 'അംഗങ്ങൾ', ar: 'الأعضاء', fr: 'Membres', es: 'Miembros' },
  staff_ph_search_id: { en: 'Search name or ID...', ta: 'பெயர் அல்லது ஐடி தேடு...', hi: 'नाम या आईडी खोजें...', te: 'పేరు లేదా ఐడి శోధించండి...', kn: 'ಹೆಸರು ಅಥವಾ ಐಡಿ ಹುಡುಕಿ...', ml: 'പേര് അല്ലെങ്കിൽ ഐഡി തിരയുക...', ar: 'ابحث بالاسم أو المعرف...', fr: 'Rechercher nom ou ID...', es: 'Buscar nombre o ID...' },
  staff_no_head: { en: 'No head assigned', ta: 'தலைவர் நியமிக்கப்படவில்லை', hi: 'कोई प्रमुख नहीं', te: 'హెడ్ నియమించబడలేదు', kn: 'ಮುಖ್ಯಸ್ಥರು ನೇಮಕವಾಗಿಲ್ಲ', ml: 'മേധാവിയില്ല', ar: 'لم يعيّن رئيس', fr: 'Aucun responsable', es: 'Sin responsable' },
  staff_no_manager: { en: 'No manager assigned', ta: 'மேலாளர் நியமிக்கப்படவில்லை', hi: 'कोई प्रबंधक नहीं', te: 'మేనేజర్ నియమించబడలేదు', kn: 'ವ್ಯವಸ್ಥಾಪಕರು ನೇಮಕವಾಗಿಲ್ಲ', ml: 'മാനേജരില്ല', ar: 'لم يعيّن مدير', fr: 'Aucun gérant', es: 'Sin gerente' },
  staff_move_dept: { en: 'Move department', ta: 'துறையை மாற்று', hi: 'विभाग बदलें', te: 'విభాగాన్ని మార్చండి', kn: 'ವಿಭಾಗ ಬದಲಿಸಿ', ml: 'വിഭാഗം മാറ്റുക', ar: 'نقل القسم', fr: 'Changer service', es: 'Mover depto' },
  staff_move_role: { en: 'Move role', ta: 'பதவியை மாற்று', hi: 'भूमिका बदलें', te: 'పాత్రను మార్చండి', kn: 'ಪಾತ್ರ ಬದಲಿಸಿ', ml: 'റോൾ മാറ്റുക', ar: 'نقل الدور', fr: 'Changer rôle', es: 'Mover rol' },
  staff_move_branch: { en: 'Move branch', ta: 'கிளையை மாற்று', hi: 'शाखा बदलें', te: 'శాఖను మార్చండి', kn: 'ಶಾಖೆ ಬದಲಿಸಿ', ml: 'ശാഖ മാറ്റുക', ar: 'نقل الفرع', fr: 'Changer agence', es: 'Mover sucursal' },
  staff_no_emp_here: { en: 'No employees here.', ta: 'இங்கு ஊழியர்கள் இல்லை.', hi: 'यहाँ कोई कर्मचारी नहीं।', te: 'ఇక్కడ ఉద్యోగులు లేరు.', kn: 'ಇಲ್ಲಿ ಉದ್ಯೋಗಿಗಳಿಲ್ಲ.', ml: 'ഇവിടെ ജീവനക്കാരില്ല.', ar: 'لا يوجد موظفون هنا.', fr: 'Aucun employé ici.', es: 'No hay empleados aquí.' },

  // Salary & Bank Page
  staff_sal_banner_title: { en: 'Sensitive Payroll & Banking Information', ta: 'ரகசிய சம்பள மற்றும் வங்கி தகவல்கள்', hi: 'संवेदनशील वेतन और बैंकिंग जानकारी', te: 'సున్నితమైన జీతం & బ్యాంకింగ్ సమాచారం', kn: 'ಸೂಕ್ಷ್ಮ ವೇತನ ಮತ್ತು ಬ್ಯಾಂಕಿಂಗ್ ಮಾಹಿತಿ', ml: 'സെൻസിറ്റീവ് ശമ്പള, ബാങ്കിംഗ് വിവരങ്ങൾ', ar: 'معلومات الرواتب والبنوك الحساسة', fr: 'Informations salariales et bancaires sensibles', es: 'Información confidencial de nómina y banco' },
  staff_sal_banner_desc: { en: 'Salary figures, PF/ESI identifiers, bank account numbers, and UPI details are confidential. Account numbers are masked in the register and every change is recorded in the audit log.', ta: 'சம்பள விவரங்கள், PF/ESI, வங்கி கணக்கு எண்கள் மற்றும் UPI தகவல்கள் ரகசியமானவை. கணக்கு எண்கள் மறைக்கப்பட்டு அனைத்து மாற்றங்களும் பதிவு செய்யப்படுகின்றன.', hi: 'वेतन, PF/ESI, बैंक खाता संख्या और UPI विवरण गोपनीय हैं। खाता संख्याएँ छिपाई जाती हैं और हर बदलाव ऑडिट लॉग में दर्ज होता है।', te: 'జీతం వివరాలు, PF/ESI, బ్యాంక్ ఖాతా నంబర్లు మరియు UPI వివరాలు గోప్యమైనవి.', kn: 'ವೇತನ ವಿವರಗಳು, PF/ESI, ಬ್ಯಾಂಕ್ ಖಾತೆ ಸಂಖ್ಯೆಗಳು ಮತ್ತು UPI ಮಾಹಿತಿ ಗೌಪ್ಯವಾಗಿರುತ್ತವೆ.', ml: 'ശമ്പള കണക്കുകൾ, PF/ESI, ബാങ്ക് അക്കൗണ്ട് നമ്പറുകൾ, UPI വിവരങ്ങൾ എന്നിവ രഹസ്യമാണ്.', ar: 'بيانات الرواتب والحسابات البنكية سرية ويتم تسجيل جميع التغييرات في سجل التدقيق.', fr: 'Les salaires, identifiants PF/ESI, comptes bancaires et UPI sont confidentiels et audités.', es: 'Los salarios, datos bancarios y UPI son confidenciales y cada cambio queda registrado.' },
  staff_sal_monthly_active: { en: 'Monthly payroll (active)', ta: 'மாதாந்திர சம்பளம் (செயலில்)', hi: 'मासिक वेतन (सक्रिय)', te: 'నెలవారీ జీతం (యాక్టివ్)', kn: 'ಮಾಸಿಕ ವೇತನ (ಸಕ್ರಿಯ)', ml: 'പ്രതിമാസ ശമ്പളം (സജീവം)', ar: 'الرواتب الشهرية (النشطين)', fr: 'Paie mensuelle (actifs)', es: 'Nómina mensual (activos)' },
  staff_sal_bank_ok: { en: 'Bank details complete', ta: 'வங்கி விவரம் முழுமை', hi: 'बैंक विवरण पूर्ण', te: 'బ్యాంక్ వివరాలు పూర్తి', kn: 'ಬ್ಯಾಂಕ್ ವಿವರಗಳು ಪೂರ್ಣ', ml: 'ബാങ്ക് വിവരങ്ങൾ പൂർണ്ണം', ar: 'البيانات البنكية مكتملة', fr: 'RIB complet', es: 'Datos bancarios completos' },
  staff_sal_bank_miss: { en: 'Bank details missing', ta: 'வங்கி விவரம் இல்லை', hi: 'बैंक विवरण अधूरा', te: 'బ్యాంక్ వివరాలు లేవు', kn: 'ಬ್ಯಾಂಕ್ ವಿವರಗಳು ಬಾಕಿ', ml: 'ബാങ്ക് വിവരങ്ങൾ ലഭ്യമല്ല', ar: 'بيانات بنكية ناقصة', fr: 'RIB manquant', es: 'Faltan datos bancarios' },
  staff_sal_only_missing: { en: 'Only missing bank / UPI', ta: 'வங்கி / UPI இல்லாதவர்கள் மட்டும்', hi: 'केवल बैंक / UPI रहित', te: 'బ్యాంక్ / UPI లేనివారు మాత్రమే', kn: 'ಬ್ಯಾಂಕ್ / UPI ಇಲ್ಲದವರು ಮಾತ್ರ', ml: 'ബാങ്ക് / UPI ഇല്ലാത്തവർ മാത്രം', ar: 'ناقصو البنك / UPI فقط', fr: 'RIB / UPI manquants seuls', es: 'Solo sin banco / UPI' },
  staff_sal_register: { en: 'Salary & Bank Register', ta: 'சம்பளம் & வங்கி பதிவேடு', hi: 'वेतन और बैंक रजिस्टर', te: 'జీతం & బ్యాంక్ రిజిస్టర్', kn: 'ವೇತನ ಮತ್ತು ಬ್ಯಾಂಕ್ ರಿಜಿಸ್ಟರ್', ml: 'ശമ്പളവും ബാങ്ക് രജിസ്റ്ററും', ar: 'سجل الرواتب والبنك', fr: 'Registre des salaires et banques', es: 'Registro de salarios y bancos' },
  staff_sal_save_changes: { en: 'Save changes', ta: 'மாற்றங்களைச் சேமி', hi: 'बदलाव सहेजें', te: 'మార్పులు సేవ్ చేయండి', kn: 'ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಿ', ml: 'മാറ്റങ്ങൾ സേവ് ചെയ്യുക', ar: 'حفظ التغييرات', fr: 'Enregistrer', es: 'Guardar cambios' },
  staff_col_salary: { en: 'Salary', ta: 'சம்பளம்', hi: 'वेतन', te: 'జీతం', kn: 'ವೇತನ', ml: 'ശമ്പളം', ar: 'الراتب', fr: 'Salaire', es: 'Salario' },
  staff_col_bank: { en: 'Bank', ta: 'வங்கி', hi: 'बैंक', te: 'బ్యాంక్', kn: 'ಬ್ಯಾಂಕ್', ml: 'ബാങ്ക്', ar: 'البنك', fr: 'Banque', es: 'Banco' },
  staff_col_acc_end: { en: 'Account ending', ta: 'கணக்கு எண்', hi: 'खाता अंत', te: 'ఖాతా చివరి అంకెలు', kn: 'ಖಾತೆ ಕೊನೆ', ml: 'അക്കൗണ്ട് അവസാനം', ar: 'نهاية الحساب', fr: 'Fin de compte', es: 'Fin de cuenta' },

  // Performance Page
  staff_perf_reviews_month: { en: 'Reviews this month', ta: 'இந்த மாத மதிப்பாய்வுகள்', hi: 'इस माह की समीक्षाएँ', te: 'ఈ నెల సమీక్షలు', kn: 'ಈ ತಿಂಗಳ ವಿಮರ್ಶೆಗಳು', ml: 'ഈ മാസത്തെ അവലോകനങ്ങൾ', ar: 'تقييمات هذا الشهر', fr: 'Évaluations ce mois', es: 'Reseñas este mes' },
  staff_perf_avg_rating: { en: 'Average rating', ta: 'சராசரி மதிப்பீடு', hi: 'औसत रेटिंग', te: 'సగటు రేటింగ్', kn: 'ಸರಾಸರಿ ರೇಟಿಂಗ್', ml: 'ശരാശരി റേറ്റിംഗ്', ar: 'متوسط التقييم', fr: 'Note moyenne', es: 'Calificación promedio' },
  staff_perf_top: { en: 'Top performer', ta: 'சிறந்த பணியாளர்', hi: 'शीर्ष प्रदर्शनकर्ता', te: 'ఉత్తమ ప్రదర్శన', kn: 'ಉತ್ತಮ ಸಾಧಕ', ml: 'മികച്ച പ്രകടനം', ar: 'الأفضل أداءً', fr: 'Meilleur employé', es: 'Mejor desempeño' },
  staff_perf_pending: { en: 'Pending reviews', ta: 'நிலுவை மதிப்பாய்வுகள்', hi: 'लंबित समीक्षाएँ', te: 'పెండింగ్ సమీక్షలు', kn: 'ಬಾಕಿ ವಿಮರ್ಶೆಗಳು', ml: 'ബാക്കിയുള്ള അവലോകനങ്ങൾ', ar: 'تقييمات معلقة', fr: 'Évaluations en attente', es: 'Reseñas pendientes' },
  staff_perf_note: { en: 'Rating = average of quality, punctuality, feedback and on-time % (out of 5).', ta: 'மதிப்பீடு = தரம், நேரந்தவறாமை, கருத்து மற்றும் சரியான நேர % சராசரி (5 க்கு).', hi: 'रेटिंग = गुणवत्ता, समयबद्धता, फ़ीडबैक और ऑन-टाइम % का औसत (5 में से)।', te: 'రేటింగ్ = నాణ్యత, సమయపాలన, అభిప్రాయం మరియు ఆన్-టైమ్ % సగటు (5కి).', kn: 'ರೇಟಿಂಗ್ = ಗುಣಮಟ್ಟ, ಸಮಯಪಾಲನೆ, ಪ್ರತಿಕ್ರಿಯೆ ಮತ್ತು ಸಮಯಕ್ಕೆ ಸರಿಯಾದ % ಸರಾಸರಿ (5ಕ್ಕೆ).', ml: 'റേറ്റിംഗ് = ഗുണനിലവാരം, കൃത്യനിഷ്ഠ, പ്രതികരണം എന്നിവയുടെ ശരാശരി (5-ൽ).', ar: 'التقييم = متوسط الجودة والالتزام بالوقت والتغذية الراجعة ونسبة التسليم في الوقت (من 5).', fr: 'Note = moyenne qualité, ponctualité, avis et ponctualité % (sur 5).', es: 'Calificación = promedio de calidad, puntualidad, opinión y cumplimiento % (sobre 5).' },
  staff_perf_title: { en: 'Performance Reviews', ta: 'செயல்திறன் மதிப்பாய்வுகள்', hi: 'प्रदर्शन समीक्षाएँ', te: 'పనితీరు సమీక్షలు', kn: 'ಕಾರ್ಯಕ್ಷಮತೆ ವಿಮರ್ಶೆಗಳು', ml: 'പ്രകടന അവലോകനങ്ങൾ', ar: 'تقييمات الأداء', fr: 'Évaluations de performance', es: 'Evaluaciones de rendimiento' },
  staff_perf_review_btn: { en: 'Review', ta: 'மதிப்பிடு', hi: 'समीक्षा', te: 'సమీక్ష', kn: 'ವಿಮರ್ಶೆ', ml: 'അവലോകനം', ar: 'تقييم', fr: 'Évaluer', es: 'Evaluar' },
  staff_perf_remarks_btn: { en: 'Remarks', ta: 'குறிப்புகள்', hi: 'टिप्पणी', te: 'వ్యాఖ్యలు', kn: 'ಟಿಪ್ಪಣಿಗಳು', ml: 'കുറിപ്പുകൾ', ar: 'ملاحظات', fr: 'Remarques', es: 'Observaciones' },
  staff_perf_save_btn: { en: 'Save review', ta: 'மதிப்பாய்வை சேமி', hi: 'समीक्षा सहेजें', te: 'సమీక్ష సేవ్ చేయండి', kn: 'ವಿಮರ್ಶೆ ಉಳಿಸಿ', ml: 'അവലോകനം സേവ് ചെയ്യുക', ar: 'حفظ التقييم', fr: 'Enregistrer', es: 'Guardar reseña' },

  // Reports Page
  staff_rep_types: { en: 'Report Types', ta: 'அறிக்கை வகைகள்', hi: 'रिपोर्ट प्रकार', te: 'నివేదిక రకాలు', kn: 'ವರದಿ ವಿಧಗಳು', ml: 'റിപ്പോർട്ട് തരങ്ങൾ', ar: 'أنواع التقارير', fr: 'Types de rapports', es: 'Tipos de informes' },
  staff_rep_rows: { en: '{count} row(s).', ta: '{count} வரிசை(கள்).', hi: '{count} पंक्ति(याँ)।', te: '{count} వరుస(లు).', kn: '{count} ಸಾಲು(ಗಳು).', ml: '{count} വരി(കൾ).', ar: '{count} صف(وف).', fr: '{count} ligne(s).', es: '{count} fila(s).' },
  staff_rep_employees: { en: 'Employee list', ta: 'ஊழியர் பட்டியல்', hi: 'कर्मचारी सूची', te: 'ఉద్యోగుల జాబితా', kn: 'ಉದ್ಯೋಗಿ ಪಟ್ಟಿ', ml: 'ജീവനക്കാരുടെ പട്ടിക', ar: 'قائمة الموظفين', fr: 'Liste des employés', es: 'Lista de empleados' },
  staff_rep_status: { en: 'Active / inactive', ta: 'செயலில் / செயலில் இல்லை', hi: 'सक्रिय / निष्क्रिय', te: 'యాక్టివ్ / నిష్క్రియం', kn: 'ಸಕ್ರಿಯ / ನಿಷ್ಕ್ರಿಯ', ml: 'സജീവം / നിഷ്ക്രിയം', ar: 'نشط / غير نشط', fr: 'Actifs / inactifs', es: 'Activos / inactivos' },
  staff_rep_dept: { en: 'Department-wise', ta: 'துறை வாரியாக', hi: 'विभाग-वार', te: 'విభాగాల వారీగా', kn: 'ವಿಭಾಗವಾರು', ml: 'വിഭാഗം തിരിച്ച്', ar: 'حسب القسم', fr: 'Par service', es: 'Por departamento' },
  staff_rep_branch: { en: 'Branch-wise', ta: 'கிளை வாரியாக', hi: 'शाखा-वार', te: 'శాఖల వారీగా', kn: 'ಶಾಖಾವಾರು', ml: 'ശാഖ തിരിച്ച്', ar: 'حسب الفرع', fr: 'Par agence', es: 'Por sucursal' },
  staff_rep_joining: { en: 'Joining report', ta: 'சேர்க்கை அறிக்கை', hi: 'जॉइनिंग रिपोर्ट', te: 'చేరిన తేదీ నివేదిక', kn: 'ಸೇರ್ಪಡೆ ವರದಿ', ml: 'ചേർന്ന തീയതി റിപ്പോർട്ട്', ar: 'تقرير الالتحاق', fr: "Rapport d'embauche", es: 'Informe de ingreso' },
  staff_rep_salary: { en: 'Salary summary', ta: 'சம்பள சுருக்கம்', hi: 'वेतन सारांश', te: 'జీతం సారాంశం', kn: 'ವೇತನ ಸಾರಾಂಶ', ml: 'ശമ്പള സംഗ്രഹം', ar: 'ملخص الرواتب', fr: 'Résumé des salaires', es: 'Resumen de salarios' },
  staff_rep_docs: { en: 'Document status', ta: 'ஆவண நிலை', hi: 'दस्तावेज़ स्थिति', te: 'పత్రాల స్థితి', kn: 'ದಾಖಲೆ ಸ್ಥಿತಿ', ml: 'രേഖകളുടെ നില', ar: 'حالة المستندات', fr: 'État des documents', es: 'Estado de documentos' },

  // Audit Page
  staff_aud_total: { en: 'Total events', ta: 'மொத்த நிகழ்வுகள்', hi: 'कुल घटनाएँ', te: 'మొత్తం సంఘటనలు', kn: 'ಒಟ್ಟು ಘಟನೆಗಳು', ml: 'ആകെ സംഭവങ്ങൾ', ar: 'إجمالي الأحداث', fr: 'Total événements', es: 'Eventos totales' },
  staff_aud_today: { en: 'Today', ta: 'இன்று', hi: 'आज', te: 'నేడు', kn: 'ಇಂದು', ml: 'ഇന്ന്', ar: 'اليوم', fr: "Aujourd'hui", es: 'Hoy' },
  staff_aud_salary_chg: { en: 'Salary & bank changes', ta: 'சம்பளம் & வங்கி மாற்றங்கள்', hi: 'वेतन व बैंक बदलाव', te: 'జీతం & బ్యాంక్ మార్పులు', kn: 'ವೇತನ & ಬ್ಯಾಂಕ್ ಬದಲಾವಣೆ', ml: 'ശമ്പളം & ബാങ്ക് മാറ്റങ്ങൾ', ar: 'تغييرات الراتب والبنك', fr: 'Modifs salaire & banque', es: 'Cambios de salario y banco' },
  staff_aud_profile_edits: { en: 'Profile edits', ta: 'சுயவிவர திருத்தங்கள்', hi: 'प्रोफ़ाइल संपादन', te: 'ప్రొఫైల్ మార్పులు', kn: 'ಪ್ರೊಫೈಲ್ ತಿದ್ದುಪಡಿಗಳು', ml: 'പ്രൊഫൈൽ മാറ്റങ്ങൾ', ar: 'تعديلات الملف الشخصي', fr: 'Modifs de profil', es: 'Ediciones de perfil' },
  staff_aud_all_actions: { en: 'All actions', ta: 'அனைத்து செயல்கள்', hi: 'सभी क्रियाएँ', te: 'అన్ని చర్యలు', kn: 'ಎಲ್ಲಾ ಕ್ರಿಯೆಗಳು', ml: 'എല്ലാ നടപടികളും', ar: 'جميع الإجراءات', fr: 'Toutes les actions', es: 'Todas las acciones' },
  staff_aud_log: { en: 'Staff Audit Log', ta: 'பணியாளர் தணிக்கை பதிவு', hi: 'स्टाफ ऑडिट लॉग', te: 'స్టాఫ్ ఆడిట్ లాగ్', kn: 'ಸಿಬ್ಬಂದಿ ಆಡಿಟ್ ಲಾಗ್', ml: 'സ്റ്റാഫ് ഓഡിറ്റ് ലോഗ്', ar: 'سجل تدقيق الموظفين', fr: "Journal d'audit RH", es: 'Registro de auditoría' },
  staff_aud_when: { en: 'When', ta: 'எப்போது', hi: 'कब', te: 'ఎప్పుడు', kn: 'ಯಾವಾಗ', ml: 'എപ്പോൾ', ar: 'متى', fr: 'Quand', es: 'Cuándo' },
  staff_aud_area: { en: 'Employee / area', ta: 'ஊழியர் / பகுதி', hi: 'कर्मचारी / क्षेत्र', te: 'ఉద్యోగి / విభాగం', kn: 'ಉದ್ಯೋಗಿ / ವಿಭಾಗ', ml: 'ജീവനക്കാരൻ / മേഖല', ar: 'الموظف / القسم', fr: 'Employé / zone', es: 'Empleado / área' },
  staff_aud_what: { en: 'What changed', ta: 'மாறிய விவரம்', hi: 'क्या बदला', te: 'ఏమి మారింది', kn: 'ಏನು ಬದಲಾಗಿದೆ', ml: 'എന്ത് മാറി', ar: 'ما الذي تغير', fr: 'Modification', es: 'Qué cambió' },
  staff_aud_by: { en: 'By', ta: 'யாரால்', hi: 'द्वारा', te: 'ద్వారా', kn: 'ಮೂಲಕ', ml: 'ആരാണ്', ar: 'بواسطة', fr: 'Par', es: 'Por' },
  staff_aud_empty: { en: 'No activity found.', ta: 'நடவடிக்கை இல்லை.', hi: 'कोई गतिविधि नहीं।', te: 'చర్య కనుగొనబడలేదు.', kn: 'ಚಟುವಟಿಕೆ ಕಂಡುಬಂದಿಲ್ಲ.', ml: 'പ്രവർത്തനങ്ങളൊന്നുമില്ല.', ar: 'لا يوجد نشاط.', fr: 'Aucune activité.', es: 'Sin actividad.' },

  // Employee Form sections
  staff_sec_personal: { en: '01 · Personal Details', ta: '01 · தனிப்பட்ட விவரங்கள்', hi: '01 · व्यक्तिगत विवरण', te: '01 · వ్యక్తిగత వివరాలు', kn: '01 · ವೈಯಕ್ತಿಕ ವಿವರಗಳು', ml: '01 · വ്യക്തിഗത വിവരങ്ങൾ', ar: '01 · البيانات الشخصية', fr: '01 · Informations personnelles', es: '01 · Datos personales' },
  staff_sec_job: { en: '02 · Job Details', ta: '02 · பணி விவரங்கள்', hi: '02 · नौकरी विवरण', te: '02 · ఉద్యోగ వివరాలు', kn: '02 · ಉದ್ಯೋಗ ವಿವರಗಳು', ml: '02 · ജോലി വിവരങ്ങൾ', ar: '02 · تفاصيل الوظيفة', fr: '02 · Détails du poste', es: '02 · Detalles del puesto' },
  staff_sec_docs: { en: '03 · Documents', ta: '03 · ஆவணங்கள்', hi: '03 · दस्तावेज़', te: '03 · పత్రాలు', kn: '03 · ದಾಖಲೆಗಳು', ml: '03 · രേഖകൾ', ar: '03 · المستندات', fr: '03 · Documents', es: '03 · Documentos' },
  staff_sec_salary: { en: '04 · Salary & Bank Details', ta: '04 · சம்பளம் & வங்கி விவரங்கள்', hi: '04 · वेतन व बैंक विवरण', te: '04 · జీతం & బ్యాంక్ వివరాలు', kn: '04 · ವೇತನ & ಬ್ಯಾಂಕ್ ವಿವರಗಳು', ml: '04 · ശമ്പളവും ബാങ്ക് വിവരങ്ങളും', ar: '04 · الراتب والبنك', fr: '04 · Salaire & Banque', es: '04 · Salario y Banco' },
  staff_sec_crm: { en: '05 · CRM Access', ta: '05 · CRM அணுகல்', hi: '05 · CRM पहुँच', te: '05 · CRM యాక్సెస్', kn: '05 · CRM ಪ್ರವೇಶ', ml: '05 · CRM ആക്സസ്', ar: '05 · صلاحية النظام', fr: '05 · Accès CRM', es: '05 · Acceso CRM' },
};

const LANGS: StaffLangCode[] = ['en', 'ta', 'hi', 'te', 'kn', 'ml', 'ar', 'fr', 'es'];

export const STAFF_TRANSLATIONS: Record<StaffLangCode, Dict> = LANGS.reduce(
  (acc, code) => {
    const dict: Dict = {};
    for (const [k, row] of Object.entries(RAW)) {
      dict[k] = row[code];
    }
    acc[code] = dict;
    return acc;
  },
  {} as Record<StaffLangCode, Dict>
);
