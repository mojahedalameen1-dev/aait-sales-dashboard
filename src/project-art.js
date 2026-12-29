import {
    createElement, AppWindow, BookOpen, Bot, Building2, CalendarCheck, Car, ChartColumn, ChefHat, CircleHelp,
    Coffee, CreditCard, FileSignature, Fuel, Gamepad2, Gauge, Globe, GraduationCap, HandHeart, Heart,
    HeartPulse, House, KeyRound, LayoutDashboard, Lightbulb, MapPin, Megaphone, MessageCircle, MousePointer2,
    Package, Pencil, Plane, Scissors, Settings, ShoppingCart, Smartphone, Sparkles, Star, Store, Tag, Target,
    Ticket, TrendingUp, Trophy, Truck, Users, UtensilsCrossed, Wallet, Wrench
} from 'lucide';

/** One large subject and two small companions for each project kind. */
const ART = {
    marketing: [Megaphone, TrendingUp, Target],
    systems: [LayoutDashboard, Settings, ChartColumn],
    realestate: [Building2, KeyRound, MapPin],
    delivery: [Truck, Package, MapPin],
    ai: [Bot, Sparkles, MessageCircle],
    maintenance: [Wrench, House, Settings],
    website: [AppWindow, Globe, MousePointer2],
    games: [Gamepad2, Trophy, Star],
    finance: [Wallet, FileSignature, CreditCard],
    social: [Users, Heart, HandHeart],
    stores: [ShoppingCart, Tag, Store],
    food: [UtensilsCrossed, ChefHat, Coffee],
    education: [GraduationCap, BookOpen, Pencil],
    cars: [Car, Fuel, Gauge],
    travel: [Plane, CalendarCheck, Ticket],
    health: [HeartPulse, Scissors, Sparkles],
    app: [Smartphone, Lightbulb, CircleHelp]
};

const cache = new Map();

export function renderProjectArt(type) {
    if (!cache.has(type)) {
        cache.set(type, (ART[type] || ART.app)
            .map((icon, index) => createElement(icon, { class: `art-icon art-${index}` }).outerHTML)
            .join(''));
    }
    return cache.get(type);
}
