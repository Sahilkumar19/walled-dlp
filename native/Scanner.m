#import <Foundation/Foundation.h>
#import <PDFKit/PDFKit.h>
#import <Vision/Vision.h>
#import <ImageIO/ImageIO.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#import <math.h>

typedef NS_ENUM(int, Verdict) { Unscannable = -1, Clean = 0, Sensitive = 1 };
static const NSInteger PixelLimit = 20000000;

static Verdict recognize(CGImageRef image, CGImagePropertyOrientation orientation, NSString *marker) {
    VNRecognizeTextRequest *request = [[VNRecognizeTextRequest alloc] init];
    request.recognitionLevel = VNRequestTextRecognitionLevelAccurate;
    request.recognitionLanguages = @[@"en-US"];
    request.usesLanguageCorrection = NO;
    request.customWords = @[marker];
    VNImageRequestHandler *handler = [[VNImageRequestHandler alloc] initWithCGImage:image orientation:orientation options:@{}];
    if (![handler performRequests:@[request] error:nil] || !request.results) return Unscannable;
    for (VNRecognizedTextObservation *line in request.results) {
        for (VNRecognizedText *candidate in [line topCandidates:3]) {
            if ([candidate.string containsString:marker]) return Sensitive;
        }
    }
    return Clean;
}

static Verdict scanImage(NSData *data, NSString *format, NSString *marker) {
    CGImageSourceRef source = CGImageSourceCreateWithData((__bridge CFDataRef)data, NULL);
    if (!source) return Unscannable;
    NSString *type = (__bridge NSString *)CGImageSourceGetType(source);
    NSString *expected = @{@"png": UTTypePNG.identifier, @"jpeg": UTTypeJPEG.identifier, @"webp": UTTypeWebP.identifier}[format];
    NSDictionary *props = CFBridgingRelease(CGImageSourceCopyPropertiesAtIndex(source, 0, NULL));
    NSInteger width = [props[(__bridge NSString *)kCGImagePropertyPixelWidth] integerValue];
    NSInteger height = [props[(__bridge NSString *)kCGImagePropertyPixelHeight] integerValue];
    Verdict result = Unscannable;
    if ([type isEqualToString:expected] && CGImageSourceGetCount(source) == 1 &&
        CGImageSourceGetStatus(source) == kCGImageStatusComplete && width > 0 && height > 0 && width <= PixelLimit / height) {
        CGImageRef image = CGImageSourceCreateImageAtIndex(source, 0, NULL);
        if (image) {
            unsigned orientation = [props[(__bridge NSString *)kCGImagePropertyOrientation] unsignedIntValue];
            if (CGImageSourceGetStatusAtIndex(source, 0) == kCGImageStatusComplete)
                result = recognize(image, orientation ?: kCGImagePropertyOrientationUp, marker);
            CGImageRelease(image);
        }
    }
    CFRelease(source);
    return result;
}

static Verdict scanPage(PDFPage *page, NSString *marker) {
    CGPDFPageRef ref = page.pageRef;
    if (!ref) return Unscannable;
    CGRect box = CGPDFPageGetBoxRect(ref, kCGPDFMediaBox);
    BOOL rotated = abs(CGPDFPageGetRotationAngle(ref)) % 180 == 90;
    double width = ceil((rotated ? box.size.height : box.size.width) * 2.5);
    double height = ceil((rotated ? box.size.width : box.size.height) * 2.5);
    if (!(width >= 1 && height >= 1 && width * height <= PixelLimit)) return Unscannable;
    CGColorSpaceRef rgb = CGColorSpaceCreateDeviceRGB();
    CGContextRef ctx = CGBitmapContextCreate(NULL, width, height, 8, 0, rgb, kCGImageAlphaNoneSkipLast);
    CGColorSpaceRelease(rgb);
    if (!ctx) return Unscannable;
    CGRect bounds = CGRectMake(0, 0, width, height);
    CGContextSetRGBFillColor(ctx, 1, 1, 1, 1);
    CGContextFillRect(ctx, bounds);
    CGContextConcatCTM(ctx, CGPDFPageGetDrawingTransform(ref, kCGPDFMediaBox, bounds, 0, true));
    CGContextDrawPDFPage(ctx, ref);
    CGImageRef image = CGBitmapContextCreateImage(ctx);
    CGContextRelease(ctx);
    if (!image) return Unscannable;
    Verdict visual = recognize(image, kCGImagePropertyOrientationUp, marker);
    CGImageRelease(image);
    if (visual == Unscannable) return Unscannable;
    return visual == Sensitive || [page.string containsString:marker] ? Sensitive : Clean;
}

static Verdict scanPDF(NSData *data, NSString *marker) {
    PDFDocument *document = [[PDFDocument alloc] initWithData:data];
    if (!document || document.isEncrypted || document.pageCount < 1 || document.pageCount > 50) return Unscannable;
    Verdict result = Clean;
    for (NSUInteger index = 0; index < document.pageCount; index++) {
        @autoreleasepool {
            Verdict current = scanPage([document pageAtIndex:index], marker);
            if (current == Unscannable) return Unscannable;
            if (current == Sensitive) result = Sensitive;
        }
    }
    return result;
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 3) return 2;
        NSData *data = [NSFileHandle.fileHandleWithStandardInput readDataToEndOfFile];
        if (!data.length || data.length > 8 * 1024 * 1024) return 2;
        NSString *format = [NSString stringWithUTF8String:argv[1]];
        NSString *marker = [NSString stringWithUTF8String:argv[2]];
        Verdict result = [format isEqualToString:@"pdf"] ? scanPDF(data, marker) : scanImage(data, format, marker);
        if (result == Unscannable) return 2;
        puts(result == Sensitive ? "SENSITIVE" : "CLEAN");
    }
    return 0;
}
