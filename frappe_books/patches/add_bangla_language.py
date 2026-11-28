from frappe_books.languages import ensure_languages


def execute():
	"""Let an existing site's users pick Bangla (Bangladesh)."""
	ensure_languages()
