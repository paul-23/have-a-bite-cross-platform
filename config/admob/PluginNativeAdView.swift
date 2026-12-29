// Copia de @capacitor-community/admob 8.5.1 (MIT) con el formato pequeño rehecho para Have a Bite.
// scripts/native.mjs la pone en su sitio después de sincronizar.
import Foundation
import GoogleMobileAds
import UIKit

final class PluginNativeAdView: NativeAdView {
    private let isSmall: Bool
    private let attributionLabel = UILabel()
    private let headlineLabel = UILabel()
    private let bodyLabel = UILabel()
    private let advertiserLabel = UILabel()
    private let iconImageView = UIImageView()
    private let actionButton = UIButton(type: .system)
    private let nativeMediaView = MediaView()

    init(nativeAd: NativeAd, template: String, style: [String: Any]) {
        self.isSmall = template == "small"
        super.init(frame: .zero)
        clipsToBounds = true
        configure(nativeAd: nativeAd, style: style)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        if isSmall { return layoutRow() }
        let padding: CGFloat = 12
        let available = bounds.insetBy(dx: padding, dy: padding)

        attributionLabel.frame = CGRect(x: padding, y: padding, width: 28, height: 20)

        do {
            let mediaHeight = max(120, available.height * 0.58)
            nativeMediaView.frame = CGRect(
                x: available.minX,
                y: available.minY,
                width: available.width,
                height: min(mediaHeight, available.height)
            )
            layoutDetails(
                in: CGRect(
                    x: available.minX,
                    y: nativeMediaView.frame.maxY + 8,
                    width: available.width,
                    height: max(0, available.maxY - nativeMediaView.frame.maxY - 8)
                )
            )
        }
        bringSubviewToFront(attributionLabel)
    }

    /// Icono, texto y botón en una sola fila.
    private func layoutRow() {
        let area = bounds.insetBy(dx: 16, dy: 12)
        var left = area.minX, right = area.maxX
        if !iconImageView.isHidden {
            iconImageView.frame = CGRect(x: left, y: bounds.midY - 28, width: 56, height: 56)
            left += 70
        }
        if !actionButton.isHidden {
            let width = min(132, ceil(actionButton.titleLabel?.intrinsicContentSize.width ?? 0) + 32)
            actionButton.frame = CGRect(x: right - width, y: bounds.midY - 22, width: width, height: 44)
            right -= width + 12
        }
        let width = max(0, right - left)
        let tag = attributionLabel.intrinsicContentSize
        let title = min(headlineLabel.sizeThatFits(CGSize(width: width, height: 60)).height, ceil(headlineLabel.font.lineHeight * 2))
        let body = bodyLabel.isHidden ? 0 : ceil(bodyLabel.font.lineHeight)
        let height = tag.height + 4 + 5 + title + body
        var top = bounds.midY - height / 2
        attributionLabel.frame = CGRect(x: left, y: top, width: ceil(tag.width) + 12, height: tag.height + 4)
        top = attributionLabel.frame.maxY + 5
        headlineLabel.frame = CGRect(x: left, y: top, width: width, height: title)
        bodyLabel.frame = CGRect(x: left, y: headlineLabel.frame.maxY, width: width, height: body)
    }

    private func layoutDetails(in rect: CGRect) {
        let headlineHeight = min(42, max(22, rect.height * 0.27))
        headlineLabel.frame = CGRect(x: rect.minX, y: rect.minY, width: rect.width, height: headlineHeight)
        let bodyHeight = bodyLabel.isHidden ? 0 : min(38, max(18, rect.height * 0.22))
        bodyLabel.frame = CGRect(x: rect.minX, y: headlineLabel.frame.maxY, width: rect.width, height: bodyHeight)

        let footerY = bodyLabel.frame.maxY + 4
        let footerHeight = max(0, rect.maxY - footerY)
        let iconSize = min(32, footerHeight)
        iconImageView.frame = CGRect(x: rect.minX, y: footerY, width: iconSize, height: iconSize)
        let actionWidth = actionButton.isHidden ? 0 : min(128, rect.width * 0.4)
        actionButton.frame = CGRect(x: rect.maxX - actionWidth, y: footerY, width: actionWidth, height: min(40, footerHeight))
        advertiserLabel.frame = CGRect(
            x: iconImageView.isHidden ? rect.minX : iconImageView.frame.maxX + 6,
            y: footerY,
            width: max(0, actionButton.frame.minX - (iconImageView.isHidden ? rect.minX : iconImageView.frame.maxX + 6) - 6),
            height: min(32, footerHeight)
        )
    }

    private func configure(nativeAd: NativeAd, style: [String: Any]) {
        backgroundColor = color(style["backgroundColor"] as? String) ?? .white
        layer.cornerRadius = number(style["cornerRadius"], fallback: 0)
        layer.borderWidth = number(style["borderWidth"], fallback: 0)
        layer.borderColor = (color(style["borderColor"] as? String) ?? .clear).cgColor

        configureAttribution()

        headlineLabel.text = nativeAd.headline
        headlineLabel.numberOfLines = 2
        headlineLabel.font = .boldSystemFont(
            ofSize: fontSize(style["headlineFontSize"], fallback: 16, range: 12 ... 24)
        )
        headlineLabel.textColor = color(style["headlineColor"] as? String) ?? .black
        addSubview(headlineLabel)
        headlineView = headlineLabel

        bodyLabel.text = nativeAd.body
        bodyLabel.numberOfLines = isSmall ? 1 : 2
        bodyLabel.font = .systemFont(ofSize: fontSize(style["bodyFontSize"], fallback: 13, range: 10 ... 18))
        bodyLabel.textColor = color(style["bodyColor"] as? String) ?? .darkGray
        bodyLabel.isHidden = (nativeAd.body ?? "").isEmpty
        addSubview(bodyLabel)
        bodyView = bodyLabel.isHidden ? nil : bodyLabel

        advertiserLabel.text = nativeAd.advertiser
        advertiserLabel.font = .systemFont(ofSize: 11)
        advertiserLabel.numberOfLines = 1
        advertiserLabel.isHidden = isSmall || nativeAd.advertiser == nil
        addSubview(advertiserLabel)
        advertiserView = advertiserLabel.isHidden ? nil : advertiserLabel

        iconImageView.image = nativeAd.icon?.image
        iconImageView.contentMode = .scaleAspectFill
        iconImageView.clipsToBounds = true
        iconImageView.isHidden = nativeAd.icon == nil
        addSubview(iconImageView)
        iconView = iconImageView

        actionButton.setTitle(nativeAd.callToAction, for: .normal)
        actionButton.titleLabel?.font = .systemFont(
            ofSize: fontSize(style["callToActionFontSize"], fallback: 13, range: 12 ... 18)
        )
        actionButton.setTitleColor(color(style["callToActionTextColor"] as? String) ?? .white, for: .normal)
        actionButton.backgroundColor = color(style["callToActionBackgroundColor"] as? String) ?? UIColor(
            red: 33 / 255,
            green: 150 / 255,
            blue: 243 / 255,
            alpha: 1
        )
        actionButton.isUserInteractionEnabled = false
        actionButton.isHidden = nativeAd.callToAction == nil
        addSubview(actionButton)
        callToActionView = actionButton

        if isSmall {
            let ink = headlineLabel.textColor ?? .black
            attributionLabel.text = style["attribution"] as? String ?? "Ad"
            attributionLabel.textColor = ink
            attributionLabel.backgroundColor = ink.withAlphaComponent(0.14)
            attributionLabel.layer.cornerRadius = 6
            attributionLabel.clipsToBounds = true
            headlineLabel.lineBreakMode = .byTruncatingTail
            iconImageView.layer.cornerRadius = 14
            actionButton.titleLabel?.font = .boldSystemFont(ofSize: actionButton.titleLabel?.font.pointSize ?? 14)
            actionButton.titleLabel?.lineBreakMode = .byTruncatingTail
            actionButton.layer.cornerRadius = 22
        }
        configureMedia(nativeAd)

        self.nativeAd = nativeAd
    }

    private func configureAttribution() {
        attributionLabel.text = "Ad"
        attributionLabel.textAlignment = .center
        attributionLabel.font = .boldSystemFont(ofSize: 10)
        attributionLabel.textColor = .white
        attributionLabel.backgroundColor = .darkGray
        addSubview(attributionLabel)
    }

    private func configureMedia(_ nativeAd: NativeAd) {
        guard !isSmall else { return }
        nativeMediaView.mediaContent = nativeAd.mediaContent
        nativeMediaView.contentMode = .scaleAspectFit
        nativeMediaView.clipsToBounds = true
        addSubview(nativeMediaView)
        mediaView = nativeMediaView
    }

    private func color(_ value: String?) -> UIColor? {
        guard var value = value?.trimmingCharacters(in: .whitespacesAndNewlines) else { return nil }
        if value.hasPrefix("#") { value.removeFirst() }
        guard value.count == 6 || value.count == 8, let number = UInt64(value, radix: 16) else { return nil }
        if value.count == 8 {
            return UIColor(
                red: CGFloat((number >> 24) & 0xff) / 255,
                green: CGFloat((number >> 16) & 0xff) / 255,
                blue: CGFloat((number >> 8) & 0xff) / 255,
                alpha: CGFloat(number & 0xff) / 255
            )
        }
        return UIColor(
            red: CGFloat((number >> 16) & 0xff) / 255,
            green: CGFloat((number >> 8) & 0xff) / 255,
            blue: CGFloat(number & 0xff) / 255,
            alpha: 1
        )
    }

    private func number(_ value: Any?, fallback: CGFloat) -> CGFloat {
        max(0, CGFloat((value as? NSNumber)?.doubleValue ?? Double(fallback)))
    }

    private func fontSize(_ value: Any?, fallback: CGFloat, range: ClosedRange<CGFloat>) -> CGFloat {
        min(range.upperBound, max(range.lowerBound, number(value, fallback: fallback)))
    }
}
