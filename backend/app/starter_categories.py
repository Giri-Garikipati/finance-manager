"""The ready-made categories every new account starts with.

This is only a starting point: each user can rename, add or delete any of them.
Each entry is (main category, "expense" or "income", [its sub-categories]).
"""

from sqlalchemy.orm import Session

from app.models import Category

STARTER_CATEGORIES = [
    ("Food & dining", "expense", ["Groceries", "Restaurants", "Street food", "Food delivery", "Cafes & coffee", "Snacks & sweets", "Drinks & bars"]),
    ("Transport", "expense", ["Auto & cab", "Fuel", "Metro & bus", "Trains", "Flights", "Parking & tolls", "Vehicle service"]),
    ("Housing", "expense", ["Rent", "Maintenance", "Repairs", "Deposit"]),
    ("Bills & utilities", "expense", ["Electricity", "Water", "Gas & LPG", "Mobile recharge", "Internet", "DTH & cable"]),
    ("Subscriptions", "expense", ["Video streaming", "Music streaming", "Cloud storage", "Software & apps", "News & magazines", "Gaming", "Learning apps"]),
    ("Shopping", "expense", ["Electronics", "Clothes & shoes", "Bags & accessories", "Home & kitchen", "Furniture & decor", "Stationery"]),
    ("Entertainment", "expense", ["Movies", "Concerts & events", "Games", "Hobbies", "Sports"]),
    ("Health", "expense", ["Medicines", "Doctor visits", "Lab tests", "Dental", "Eye care", "Health insurance", "Gym & fitness"]),
    ("Education", "expense", ["College fees", "Books", "Online courses", "Exam fees", "Coaching", "Language classes"]),
    ("Personal care", "expense", ["Salon & haircut", "Skincare", "Toiletries", "Laundry"]),
    ("Travel", "expense", ["Hotels & stays", "Sightseeing", "Visa & passport", "Travel insurance", "Local travel"]),
    ("Family & friends", "expense", ["Gifts", "Family support", "Celebrations", "Treating friends"]),
    ("Moving to Germany", "expense", ["University applications", "Visa fees", "Blocked account", "Flights", "Health insurance", "German course"]),
    ("Finance & fees", "expense", ["Bank charges", "Card fees", "Loan EMI", "Interest paid", "Insurance premiums"]),
    ("Donations", "expense", ["Religious", "Charity & NGOs", "Crowdfunding"]),
    ("Other", "expense", ["Cash withdrawal", "Miscellaneous"]),
    ("Income", "income", ["Salary", "Part-time job", "Stipend & scholarship", "Freelance", "Money from home", "Interest", "Refunds & cashback", "Gifts received", "Selling things"]),
]


def add_starter_categories(db: Session, user_id: int) -> dict[tuple[str, str | None], Category]:
    """Add the starter list for a new user. The caller commits.

    Returns the new categories by name, for example ("Food & dining", "Street food")
    for a sub-category and ("Shopping", None) for a main one, so the starter rules
    can point at them.
    """
    created = {}
    for name, category_type, sub_names in STARTER_CATEGORIES:
        main = Category(user_id=user_id, name=name, type=category_type)
        # Putting the sub-categories in this list also sets each one's parent.
        main.sub_categories = [
            Category(user_id=user_id, name=sub_name, type=category_type) for sub_name in sub_names
        ]
        db.add(main)
        created[(name, None)] = main
        for sub in main.sub_categories:
            created[(name, sub.name)] = sub
    return created
