"""Languages Books ships its own translation for, beyond the ones Frappe lists."""

import frappe

# Bangla as written in Bangladesh, translated in locale/bn_BD.po. Frappe reads `bn-BD` from
# bn_BD.mo and falls back to its own `bn` strings for anything outside Books.
BANGLA = {
	"language_code": "bn-BD",
	"language_name": "বাংলা (বাংলাদেশ)",
	"date_format": "dd/mm/yyyy",
	"number_format": "#,##,###.##",
	"first_day_of_the_week": "Saturday",
}


def ensure_languages():
	"""Make Bangla (Bangladesh) a language users can pick."""
	code = BANGLA["language_code"]
	if frappe.db.exists("Language", code):
		if not frappe.db.get_value("Language", code, "enabled"):
			language = frappe.get_doc("Language", code)
			language.enabled = 1
			language.save(ignore_permissions=True)
		return
	frappe.get_doc({"doctype": "Language", "enabled": 1, **BANGLA}).insert(ignore_permissions=True)
